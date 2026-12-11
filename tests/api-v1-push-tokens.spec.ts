import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { clearRateLimit } from "../src/lib/rate-limit";
import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("API v1 Push Tokens E2E tests");

function strongPassword(): string {
  return `P1!${randomBytes(12).toString("base64url")}aA1`;
}

function makeExpoToken(tag: string): string {
  return `ExponentPushToken[test_${tag}_${randomBytes(8).toString("hex")}]`;
}

test.describe("T1: /api/v1/notifications/push-tokens", () => {
  const createdUserIds: string[] = [];
  const rateLimitKeys: string[] = [];

  test.afterAll(async () => {
    for (const key of rateLimitKeys) {
      await clearRateLimit(key).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await prisma.pushDevice
        .deleteMany({ where: { userId: { in: createdUserIds } } })
        .catch(() => {});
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

  async function createVerifiedUser(opts?: { mustChangePassword?: boolean }) {
    const suffix = randomBytes(6).toString("hex");
    const email = `push.t1.${suffix}@example.test`;
    const password = strongPassword();
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        name: `Push Tester ${suffix}`,
        email,
        emailVerified: new Date(),
        onboardingCompletedAt: new Date(),
        city: "Rabat",
        age: 23,
        termsAcceptedAt: new Date(),
        termsVersion: "2026-04",
        role: "USER",
        ...(opts?.mustChangePassword
          ? {
              mustChangePassword: true,
              tempPasswordHash: passwordHash,
              tempPasswordExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
            }
          : { passwordHash }),
      },
      select: { id: true, email: true },
    });
    createdUserIds.push(user.id);
    rateLimitKeys.push(
      `push_token_reg:${user.id}`,
      `push_token_del:${user.id}`,
      `auth_login:${email}`,
    );
    return { id: user.id, email, password };
  }

  test("rejects anonymous (401), password_change_only (403), and invalid payloads (400)", async ({
    request,
  }) => {
    test.setTimeout(60_000);
    const anonPost = await request.post("/api/v1/notifications/push-tokens", {
      data: { token: makeExpoToken("anon"), platform: "ANDROID" },
    });
    expect(anonPost.status()).toBe(401);

    const anonDel = await request.delete("/api/v1/notifications/push-tokens", {
      data: { token: makeExpoToken("anon_del") },
    });
    expect(anonDel.status()).toBe(401);

    const tempUser = await createVerifiedUser({ mustChangePassword: true });
    const tempLogin = await request.post("/api/v1/auth/login", {
      data: { email: tempUser.email, password: tempUser.password },
    });
    expect(tempLogin.status()).toBe(200);
    const { accessToken: tempToken } = await tempLogin.json();

    const scopePost = await request.post("/api/v1/notifications/push-tokens", {
      headers: { Authorization: `Bearer ${tempToken}` },
      data: { token: makeExpoToken("scope"), platform: "IOS" },
    });
    expect(scopePost.status()).toBe(403);
    expect((await scopePost.json()).error.code).toBe("PASSWORD_CHANGE_REQUIRED");

    const scopeDel = await request.delete("/api/v1/notifications/push-tokens", {
      headers: { Authorization: `Bearer ${tempToken}` },
      data: { token: makeExpoToken("scope") },
    });
    expect(scopeDel.status()).toBe(403);

    const normalUser = await createVerifiedUser();
    const loginRes = await request.post("/api/v1/auth/login", {
      data: { email: normalUser.email, password: normalUser.password },
    });
    const { accessToken } = await loginRes.json();

    const badToken = await request.post("/api/v1/notifications/push-tokens", {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { token: "fcm-raw-invalid-token", platform: "ANDROID" },
    });
    expect(badToken.status()).toBe(400);

    const badPlatform = await request.post("/api/v1/notifications/push-tokens", {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { token: makeExpoToken("plat"), platform: "WINDOWS" },
    });
    expect(badPlatform.status()).toBe(400);

    const emptyDel = await request.delete("/api/v1/notifications/push-tokens", {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {},
    });
    expect(emptyDel.status()).toBe(400);
  });

  test("handles upsert, cross-user reassignment, neutral cross-user delete denial, and 10-device cap", async ({
    request,
  }) => {
    test.setTimeout(90_000);
    const userA = await createVerifiedUser();
    const userB = await createVerifiedUser();

    const loginA = await (
      await request.post("/api/v1/auth/login", {
        data: { email: userA.email, password: userA.password },
      })
    ).json();
    const loginB = await (
      await request.post("/api/v1/auth/login", {
        data: { email: userB.email, password: userB.password },
      })
    ).json();

    const sharedToken = makeExpoToken("shared");

    // Upsert for user A
    const regA1 = await request.post("/api/v1/notifications/push-tokens", {
      headers: { Authorization: `Bearer ${loginA.accessToken}` },
      data: {
        token: sharedToken,
        platform: "ANDROID",
        deviceId: "dev-shared-1",
        appVersion: "1.0.0",
        locale: "ar",
      },
    });
    expect(regA1.status()).toBe(200);
    const bodyA1 = await regA1.json();
    expect(bodyA1.device.platform).toBe("ANDROID");
    expect(JSON.stringify(bodyA1)).not.toContain(sharedToken);

    // Idempotent upsert updates metadata
    const regA2 = await request.post("/api/v1/notifications/push-tokens", {
      headers: { Authorization: `Bearer ${loginA.accessToken}` },
      data: {
        token: sharedToken,
        platform: "ANDROID",
        deviceId: "dev-shared-1",
        appVersion: "1.0.1",
        locale: "en",
      },
    });
    expect(regA2.status()).toBe(200);
    expect((await regA2.json()).device.appVersion).toBe("1.0.1");

    // User B attempts to delete User A's token -> neutral response, User A's row stays
    const crossDel = await request.delete("/api/v1/notifications/push-tokens", {
      headers: { Authorization: `Bearer ${loginB.accessToken}` },
      data: { token: sharedToken },
    });
    expect(crossDel.status()).toBe(200);
    expect(await crossDel.json()).toEqual({ removed: true });

    const stillA = await prisma.pushDevice.findUnique({
      where: { token: sharedToken },
      select: { userId: true },
    });
    expect(stillA?.userId).toBe(userA.id);

    // Unknown token delete returns identical neutral response
    const unknownDel = await request.delete("/api/v1/notifications/push-tokens", {
      headers: { Authorization: `Bearer ${loginB.accessToken}` },
      data: { token: makeExpoToken("unknown") },
    });
    expect(unknownDel.status()).toBe(200);
    expect(await unknownDel.json()).toEqual({ removed: true });

    // Reassign sharedToken to User B when User B registers it
    const regB = await request.post("/api/v1/notifications/push-tokens", {
      headers: { Authorization: `Bearer ${loginB.accessToken}` },
      data: {
        token: sharedToken,
        platform: "IOS",
        deviceId: "dev-shared-1",
        locale: "en",
      },
    });
    expect(regB.status()).toBe(200);

    const movedToB = await prisma.pushDevice.findUnique({
      where: { token: sharedToken },
      select: { userId: true, apiSessionId: true, platform: true },
    });
    expect(movedToB?.userId).toBe(userB.id);
    expect(movedToB?.apiSessionId).toBe(loginB.session.id);
    expect(movedToB?.platform).toBe("IOS");

    // 10-device cap on User A: register 11 tokens and verify only 10 remain (oldest dropped)
    const tokensA: string[] = [];
    for (let i = 0; i < 11; i++) {
      const tok = makeExpoToken(`cap_${i}`);
      tokensA.push(tok);
      const r = await request.post("/api/v1/notifications/push-tokens", {
        headers: { Authorization: `Bearer ${loginA.accessToken}` },
        data: { token: tok, platform: "ANDROID", deviceId: `cap-dev-${i}` },
      });
      expect(r.status()).toBe(200);
    }

    const userADevices = await prisma.pushDevice.findMany({
      where: { userId: userA.id },
      select: { token: true },
    });
    expect(userADevices.length).toBe(10);
    expect(userADevices.map((d) => d.token)).not.toContain(tokensA[0]);
    expect(userADevices.map((d) => d.token)).toContain(tokensA[10]);

    // Owner delete by deviceId works
    const ownDel = await request.delete("/api/v1/notifications/push-tokens", {
      headers: { Authorization: `Bearer ${loginA.accessToken}` },
      data: { deviceId: "cap-dev-10" },
    });
    expect(ownDel.status()).toBe(200);
    const afterOwnDel = await prisma.pushDevice.findUnique({
      where: { token: tokensA[10] },
    });
    expect(afterOwnDel).toBeNull();
  });

  test("revokes push devices on logout, refresh-token reuse, logout-all, and password change", async ({
    request,
  }) => {
    test.setTimeout(90_000);
    const user = await createVerifiedUser();

    // 1. Logout removes device linked to that session
    const s1 = await (
      await request.post("/api/v1/auth/login", {
        data: { email: user.email, password: user.password },
      })
    ).json();
    const tokLogout = makeExpoToken("logout");
    await request.post("/api/v1/notifications/push-tokens", {
      headers: { Authorization: `Bearer ${s1.accessToken}` },
      data: { token: tokLogout, platform: "ANDROID" },
    });
    expect(await prisma.pushDevice.findUnique({ where: { token: tokLogout } })).not.toBeNull();

    const logoutRes = await request.post("/api/v1/auth/logout", {
      headers: { Authorization: `Bearer ${s1.accessToken}` },
      data: { refreshToken: s1.refreshToken },
    });
    expect(logoutRes.status()).toBe(200);
    expect(await prisma.pushDevice.findUnique({ where: { token: tokLogout } })).toBeNull();

    // 2. Refresh-token reuse revokes family and removes device
    const s2 = await (
      await request.post("/api/v1/auth/login", {
        data: { email: user.email, password: user.password },
      })
    ).json();
    const tokReuse = makeExpoToken("reuse");
    await request.post("/api/v1/notifications/push-tokens", {
      headers: { Authorization: `Bearer ${s2.accessToken}` },
      data: { token: tokReuse, platform: "IOS" },
    });
    const refreshOk = await request.post("/api/v1/auth/refresh", {
      data: { refreshToken: s2.refreshToken },
    });
    expect(refreshOk.status()).toBe(200);
    const reuseRes = await request.post("/api/v1/auth/refresh", {
      data: { refreshToken: s2.refreshToken },
    });
    expect(reuseRes.status()).toBe(401);
    expect((await reuseRes.json()).error.code).toBe("REFRESH_TOKEN_REUSED");
    expect(await prisma.pushDevice.findUnique({ where: { token: tokReuse } })).toBeNull();

    // 3. Logout-all removes all user devices
    const s3 = await (
      await request.post("/api/v1/auth/login", {
        data: { email: user.email, password: user.password },
      })
    ).json();
    const tokAll = makeExpoToken("all");
    await request.post("/api/v1/notifications/push-tokens", {
      headers: { Authorization: `Bearer ${s3.accessToken}` },
      data: { token: tokAll, platform: "ANDROID" },
    });
    const logoutAllRes = await request.post("/api/v1/auth/logout-all", {
      headers: { Authorization: `Bearer ${s3.accessToken}` },
    });
    expect(logoutAllRes.status()).toBe(200);
    expect(await prisma.pushDevice.findUnique({ where: { token: tokAll } })).toBeNull();

    // 4. Password change removes all user devices
    const s4 = await (
      await request.post("/api/v1/auth/login", {
        data: { email: user.email, password: user.password },
      })
    ).json();
    const tokPwd = makeExpoToken("pwd");
    await request.post("/api/v1/notifications/push-tokens", {
      headers: { Authorization: `Bearer ${s4.accessToken}` },
      data: { token: tokPwd, platform: "IOS" },
    });
    const newPassword = strongPassword();
    const pwdRes = await request.post("/api/v1/auth/change-password", {
      headers: { Authorization: `Bearer ${s4.accessToken}` },
      data: {
        currentPassword: user.password,
        newPassword,
        confirmNewPassword: newPassword,
      },
    });
    expect(pwdRes.status()).toBe(200);
    expect(await prisma.pushDevice.findUnique({ where: { token: tokPwd } })).toBeNull();
  });
});
