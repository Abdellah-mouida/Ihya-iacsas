import { randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { clearRateLimit } from "../src/lib/rate-limit";
import { assertDevBranchDatabase } from "./helpers/dev-guard";
import { createSyntheticUser, removeSyntheticUser } from "./helpers/synthetic-user";

assertDevBranchDatabase("Temporary-password authentication bypass regression tests");

function strongPassword(): string {
  return `Tp!${randomBytes(10).toString("base64url")}9aA`;
}

test.describe("Phase 2.5: Temporary-password bypass prevention", () => {
  test.setTimeout(90_000);
  const createdUserIds: string[] = [];
  const rateLimitKeys: string[] = [];

  test.afterAll(async () => {
    for (const key of rateLimitKeys) {
      await clearRateLimit(key).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await prisma.apiRefreshToken
        .deleteMany({ where: { session: { userId: { in: createdUserIds } } } })
        .catch(() => {});
      await prisma.apiSession
        .deleteMany({ where: { userId: { in: createdUserIds } } })
        .catch(() => {});
      await prisma.user
        .deleteMany({ where: { id: { in: createdUserIds } } })
        .catch(() => {});
    }
  });

  test("API temp-password login issues password_change_only token, blocks normal endpoints & refresh, allows change-password & logout", async ({
    request,
  }) => {
    const email = `temp-bypass-api-${randomUUID()}@example.test`;
    const originalPassword = strongPassword();
    const tempPassword = strongPassword();
    const finalPassword = strongPassword();

    rateLimitKeys.push(
      `auth_login:${email}`,
      `login_${email}`,
      `change_pwd_`,
    );

    const passwordHash = await bcrypt.hash(originalPassword, 10);
    const tempPasswordHash = await bcrypt.hash(tempPassword, 10);

    const user = await prisma.user.create({
      data: {
        name: "Temp Bypass API User",
        email,
        passwordHash,
        emailVerified: new Date(),
        city: "الرباط",
        age: 24,
        termsAcceptedAt: new Date(),
        termsVersion: "2026-10-16",
        onboardingCompletedAt: new Date(),
        role: "ADMIN",
        mustChangePassword: false,
      },
      select: { id: true },
    });
    createdUserIds.push(user.id);
    rateLimitKeys.push(`change_pwd_${user.id}`);

    // 1. Mint a pre-existing normal session BEFORE temp password reset occurs
    const preResetLogin = await request.post("/api/v1/auth/login", {
      data: { email, password: originalPassword },
    });
    expect(preResetLogin.status()).toBe(200);
    const preResetTokens = await preResetLogin.json();
    expect(preResetTokens.requiresPasswordChange).toBe(false);
    expect(typeof preResetTokens.refreshToken).toBe("string");

    // 2. Simulate password reset setting tempPasswordHash + mustChangePassword: true
    await prisma.user.update({
      where: { id: user.id },
      data: {
        tempPasswordHash,
        tempPasswordExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
        mustChangePassword: true,
      },
    });

    // 3. Pre-existing refresh token must now be rejected with 403 PASSWORD_CHANGE_REQUIRED
    const blockedRefresh = await request.post("/api/v1/auth/refresh", {
      data: { refreshToken: preResetTokens.refreshToken },
    });
    expect(blockedRefresh.status()).toBe(403);
    const blockedRefreshJson = await blockedRefresh.json();
    expect(blockedRefreshJson.error.code).toBe("PASSWORD_CHANGE_REQUIRED");

    // 4. Logging in with tempPassword returns scoped access token & NO refresh token
    const tempLogin = await request.post("/api/v1/auth/login", {
      data: { email, password: tempPassword },
    });
    expect(tempLogin.status()).toBe(200);
    const tempJson = await tempLogin.json();
    expect(tempJson.requiresPasswordChange).toBe(true);
    expect(tempJson.refreshToken).toBeNull();
    expect(tempJson.refreshExpiresAt).toBeNull();
    expect(tempJson.user?.mustChangePassword).toBe(true);

    const refreshRowsForRestrictedSession = await prisma.apiRefreshToken.count({
      where: { sessionId: tempJson.session.id },
    });
    expect(refreshRowsForRestrictedSession).toBe(0);

    const restrictedHeaders = {
      Authorization: `Bearer ${tempJson.accessToken}`,
    };

    // 5. Normal API endpoints & admin API endpoints must reject the restricted token with 403 PASSWORD_CHANGE_REQUIRED
    const protectedEndpoints: Array<{ method: "GET" | "PATCH" | "POST"; path: string; data?: unknown }> = [
      { method: "GET", path: "/api/v1/users/me" },
      {
        method: "PATCH",
        path: "/api/v1/users/me",
        data: { name: "Tampered", city: "الرباط", age: 25 },
      },
      { method: "GET", path: "/api/v1/bookings" },
      { method: "POST", path: "/api/v1/bookings", data: {} },
      { method: "GET", path: "/api/v1/auth/sessions" },
      { method: "GET", path: "/api/v1/notifications" },
      { method: "GET", path: "/api/v1/admin/users" },
      { method: "GET", path: "/api/v1/dashboard/stats" },
    ];

    for (const ep of protectedEndpoints) {
      const res = await request.fetch(ep.path, {
        method: ep.method,
        headers: restrictedHeaders,
        ...(ep.data !== undefined ? { data: ep.data } : {}),
      });
      expect(res.status(), `${ep.method} ${ep.path}`).toBe(403);
      const body = await res.json();
      expect(body.error.code).toBe("PASSWORD_CHANGE_REQUIRED");
    }

    // 6. Logout must still work for restricted token and revoke the session
    const logoutLogin = await request.post("/api/v1/auth/login", {
      data: { email, password: tempPassword },
    });
    expect(logoutLogin.status()).toBe(200);
    const logoutToken = (await logoutLogin.json()).accessToken as string;

    const logoutRes = await request.post("/api/v1/auth/logout", {
      headers: { Authorization: `Bearer ${logoutToken}` },
      data: {},
    });
    expect(logoutRes.status()).toBe(200);

    const postLogoutChange = await request.post("/api/v1/auth/change-password", {
      headers: { Authorization: `Bearer ${logoutToken}` },
      data: {
        currentPassword: tempPassword,
        newPassword: finalPassword,
        confirmNewPassword: finalPassword,
      },
    });
    expect(postLogoutChange.status()).toBe(401);

    // 7. Original restricted token CAN call /api/v1/auth/change-password
    const changeRes = await request.post("/api/v1/auth/change-password", {
      headers: restrictedHeaders,
      data: {
        currentPassword: tempPassword,
        newPassword: finalPassword,
        confirmNewPassword: finalPassword,
      },
    });
    expect(changeRes.status()).toBe(200);
    const changeJson = await changeRes.json();
    expect(changeJson.passwordChanged).toBe(true);
    expect(changeJson.sessionsRevoked).toBe(true);

    // 8. Restricted token is now revoked after password change
    const postChangeMe = await request.get("/api/v1/users/me", {
      headers: restrictedHeaders,
    });
    expect(postChangeMe.status()).toBe(401);

    // 9. Logging in with new permanent password restores full API + refresh token access
    const fullLogin = await request.post("/api/v1/auth/login", {
      data: { email, password: finalPassword },
    });
    expect(fullLogin.status()).toBe(200);
    const fullJson = await fullLogin.json();
    expect(fullJson.requiresPasswordChange).toBe(false);
    expect(typeof fullJson.refreshToken).toBe("string");
    expect(fullJson.user?.mustChangePassword).toBe(false);

    const meRes = await request.get("/api/v1/users/me", {
      headers: { Authorization: `Bearer ${fullJson.accessToken}` },
    });
    expect(meRes.status()).toBe(200);
  });

  test("unused pending temp reset is cleared when user authenticates with permanent password", async ({
    request,
  }) => {
    const email = `temp-clear-${randomUUID()}@example.test`;
    const permanentPassword = strongPassword();
    const tempPassword = strongPassword();
    rateLimitKeys.push(`auth_login:${email}`);

    const user = await prisma.user.create({
      data: {
        name: "Permanent Login Clears Temp",
        email,
        passwordHash: await bcrypt.hash(permanentPassword, 10),
        tempPasswordHash: await bcrypt.hash(tempPassword, 10),
        tempPasswordExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
        mustChangePassword: true,
        emailVerified: new Date(),
        city: "الرباط",
        age: 22,
        onboardingCompletedAt: new Date(),
      },
      select: { id: true },
    });
    createdUserIds.push(user.id);

    const loginRes = await request.post("/api/v1/auth/login", {
      data: { email, password: permanentPassword },
    });
    expect(loginRes.status()).toBe(200);
    const loginJson = await loginRes.json();
    expect(loginJson.requiresPasswordChange).toBe(false);
    expect(typeof loginJson.refreshToken).toBe("string");

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { mustChangePassword: true, tempPasswordHash: true },
    });
    expect(dbUser?.mustChangePassword).toBe(false);
    expect(dbUser?.tempPasswordHash).toBeNull();
  });

  test("Web session with mustChangePassword=true is blocked from pages and internal APIs until password change", async ({
    page,
  }) => {
    const user = await createSyntheticUser("Web Temp Bypass Guard");
    const tempPassword = strongPassword();
    const finalPassword = strongPassword();
    rateLimitKeys.push(`login_${user.email}`, `auth_login:${user.email}`, `change_pwd_${user.id}`);

    try {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          role: "ADMIN",
          city: "الرباط",
          age: 25,
          onboardingCompletedAt: new Date(),
          tempPasswordHash: await bcrypt.hash(tempPassword, 10),
          tempPasswordExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
          mustChangePassword: true,
        },
      });

      await page.goto("/login", { waitUntil: "load" });
      await page.locator('[data-testid="login-email-input"]').fill(user.email);
      await page.locator('[data-testid="login-password-input"]').fill(tempPassword);
      await page.locator('[data-testid="login-submit-btn"]').click();

      await page.waitForURL((u) => u.pathname === "/change-password", {
        timeout: 20_000,
      });

      // Protected and admin pages must redirect back to /change-password
      for (const route of ["/profile", "/settings", "/admin", "/book"]) {
        await page.goto(route, { waitUntil: "load" });
        expect(new URL(page.url()).pathname, `Redirect check for ${route}`).toBe(
          "/change-password",
        );
      }

      // Internal authenticated APIs must return 403 PASSWORD_CHANGE_REQUIRED
      const prefRes = await page.request.get("/api/user/preferences");
      expect(prefRes.status()).toBe(403);
      const privacyRes = await page.request.patch("/api/user/privacy", {
        data: { showOnlineStatus: false },
      });
      expect(privacyRes.status()).toBe(403);
      const notifRes = await page.request.get("/api/notifications");
      expect(notifRes.status()).toBe(403);

      // Wait for React hydration and session state before submitting the form
      await expect(
        page.locator('[data-testid="must-change-password-alert"]'),
      ).toBeVisible({ timeout: 15_000 });

      // Completing password change restores normal web access
      await page.locator('[data-testid="current-password-input"]').fill(tempPassword);
      await page.locator('[data-testid="new-password-input"]').fill(finalPassword);
      await page.locator('[data-testid="confirm-new-password-input"]').fill(finalPassword);
      await page.locator('[data-testid="change-password-submit-btn"]').click();

      await page.waitForURL((u) => u.pathname === "/profile", {
        timeout: 20_000,
      });
    } finally {
      await removeSyntheticUser(user.id).catch(() => {});
    }
  });
});
