import { test, expect } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { assertDevBranchDatabase } from "./helpers/dev-guard";
import { createSyntheticUser, removeSyntheticUser } from "./helpers/synthetic-user";
import { safeActionError } from "../src/lib/safe-error";
import { isSafePublicImageUrl } from "../src/lib/upload-security";
import { extractClientIpFromHeaders } from "../src/lib/request-ip";

assertDevBranchDatabase("Security input validation, anti-enumeration, and safe-error checks");

test.describe("IHY-SEC-013 & IHY-SEC-014: input bounds, contact rate limit, anti-enumeration, safe errors, request IP", () => {
  test("safeActionError redacts internal errors and keeps auth errors", () => {
    const unauthErr = new Error("Internal detail");
    unauthErr.name = "UnauthorizedError";
    const forbErr = new Error("Internal detail");
    forbErr.name = "ForbiddenError";
    expect(safeActionError(unauthErr, "Fallback")).toBe("Unauthorized");
    expect(safeActionError(forbErr, "Fallback")).toBe("Forbidden");
    expect(
      safeActionError(new Error("Prisma select * from User failed: secret"), "Generic failure"),
    ).toBe("Generic failure");
  });

  test("isSafePublicImageUrl blocks javascript: and protocol-relative URLs", () => {
    expect(isSafePublicImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafePublicImageUrl("//evil.example/img.png")).toBe(false);
    expect(isSafePublicImageUrl("/images/event.jpg")).toBe(true);
    expect(isSafePublicImageUrl("https://res.cloudinary.com/demo/image/upload/v1/a.jpg")).toBe(
      true,
    );
  });

  test("extractClientIpFromHeaders ignores spoofable headers by default and resists spoofing behind trusted proxies", () => {
    const prevVercel = process.env.VERCEL;
    const prevTrust = process.env.TRUST_PROXY_HEADERS;
    const prevProxies = process.env.TRUSTED_PROXY_IPS;

    try {
      delete process.env.VERCEL;
      delete process.env.TRUST_PROXY_HEADERS;
      delete process.env.TRUSTED_PROXY_IPS;

      const spoofed = new Headers({
        "x-vercel-forwarded-for": "203.0.113.5, 10.0.0.1",
        "x-real-ip": "198.51.100.7",
        "x-forwarded-for": "9.9.9.9, 192.0.2.44",
      });
      expect(extractClientIpFromHeaders(spoofed)).toBe("127.0.0.1");

      process.env.VERCEL = "1";
      const h1 = new Headers({
        "x-vercel-forwarded-for": "203.0.113.5, 10.0.0.1",
        "x-forwarded-for": "1.2.3.4, 203.0.113.5",
      });
      expect(extractClientIpFromHeaders(h1)).toBe("203.0.113.5");

      const h2 = new Headers({
        "x-real-ip": "198.51.100.7",
        "x-forwarded-for": "1.2.3.4, 198.51.100.7",
      });
      expect(extractClientIpFromHeaders(h2)).toBe("198.51.100.7");
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
      if (prevTrust === undefined) delete process.env.TRUST_PROXY_HEADERS;
      else process.env.TRUST_PROXY_HEADERS = prevTrust;
      if (prevProxies === undefined) delete process.env.TRUSTED_PROXY_IPS;
      else process.env.TRUSTED_PROXY_IPS = prevProxies;
    }
  });

  test("login and verify-email do not leak unverified or missing account status without valid credentials", async ({
    request,
  }) => {
    const missingEmail = `enum-missing-${Date.now()}@example.test`;
    const user = await createSyntheticUser("Unverified Enum User");
    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: null },
    });
    const unverifiedEmail = user.email;
    try {
      const [missingLogin, unverifiedWrongPwLogin, unverifiedRightPwLogin] =
        await Promise.all([
          request.post("/api/v1/auth/login", {
            data: { email: missingEmail, password: "WrongPassword123!" },
          }),
          request.post("/api/v1/auth/login", {
            data: { email: unverifiedEmail, password: "WrongPassword123!" },
          }),
          request.post("/api/v1/auth/login", {
            data: { email: unverifiedEmail, password: user.password },
          }),
        ]);

      expect(missingLogin.status()).toBe(401);
      expect(unverifiedWrongPwLogin.status()).toBe(401);
      expect(await missingLogin.json()).toEqual(await unverifiedWrongPwLogin.json());

      expect(unverifiedRightPwLogin.status()).toBe(403);
      expect((await unverifiedRightPwLogin.json()).error.code).toBe("EMAIL_NOT_VERIFIED");

      const [verifyMissing, verifyUnverified] = await Promise.all([
        request.post("/api/v1/auth/verify-email", {
          data: { email: missingEmail, code: "123456" },
        }),
        request.post("/api/v1/auth/verify-email", {
          data: { email: unverifiedEmail, code: "123456" },
        }),
      ]);
      expect(verifyMissing.status()).toBe(400);
      expect(verifyUnverified.status()).toBe(400);
      expect((await verifyMissing.json()).error.code).toBe("VERIFICATION_FAILED");
      expect((await verifyUnverified.json()).error.code).toBe("VERIFICATION_FAILED");
    } finally {
      await removeSyntheticUser(user.id);
    }
  });

  test("verify-email resend gives identical neutral response for missing vs verified emails", async ({
    page,
  }) => {
    const verifiedUser = await createSyntheticUser("Verified Resend User");
    try {
      await page.clock.install();
      await page.goto("/verify-email?email=nonexistent-sec@example.test", { waitUntil: "load" });
      await expect(page.locator('[data-testid="verify-resend"]')).toBeVisible();
      for (let i = 0; i < 62; i += 1) {
        await page.clock.runFor(1000);
      }
      await expect(page.locator('[data-testid="verify-resend"]')).toBeEnabled();
      await page.locator('[data-testid="verify-resend"]').click();
      await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
      const missingToast = (await page.locator("[data-sonner-toast]").first().innerText()).trim();

      await page.goto(`/verify-email?email=${encodeURIComponent(verifiedUser.email)}`, {
        waitUntil: "load",
      });
      await expect(page.locator('[data-testid="verify-resend"]')).toBeVisible();
      for (let i = 0; i < 62; i += 1) {
        await page.clock.runFor(1000);
      }
      await expect(page.locator('[data-testid="verify-resend"]')).toBeEnabled();
      await page.locator('[data-testid="verify-resend"]').click();
      await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
      const verifiedToast = (await page.locator("[data-sonner-toast]").first().innerText()).trim();

      expect(missingToast).toBe(verifiedToast);
    } finally {
      await removeSyntheticUser(verifiedUser.id);
    }
  });

  test("contact form rejects oversized message and never stores it in DB", async ({ page }) => {
    const testEmail = `contact-sec-${Date.now()}@example.test`;
    try {
      await page.goto("/#contact", { waitUntil: "load" });
      await page.locator("#contact #name").fill("Security Check");
      await page.locator("#contact #email").fill(testEmail);
      await page.locator("#contact #message").fill("x".repeat(2005));
      await page.locator('#contact button[type="submit"]').click();
      await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });

      const stored = await prisma.contactMessage.count({ where: { email: testEmail } });
      expect(stored).toBe(0);
    } finally {
      await prisma.contactMessage.deleteMany({ where: { email: testEmail } });
    }
  });
});
