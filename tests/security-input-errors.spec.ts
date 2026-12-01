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

  test("extractClientIpFromHeaders resists spoofed leftmost x-forwarded-for", () => {
    const h1 = new Headers({
      "x-vercel-forwarded-for": "203.0.113.5, 10.0.0.1",
      "x-forwarded-for": "1.2.3.4, 203.0.113.5",
    });
    // Without trusted-proxy opt-in, client-controlled forwarding headers are ignored.
    expect(extractClientIpFromHeaders(h1)).toBe("127.0.0.1");
    expect(extractClientIpFromHeaders(h1, { trustProxy: true })).toBe("203.0.113.5");

    const h2 = new Headers({
      "x-real-ip": "198.51.100.7",
      "x-forwarded-for": "1.2.3.4, 198.51.100.7",
    });
    expect(extractClientIpFromHeaders(h2, { trustProxy: true })).toBe("198.51.100.7");

    const h3 = new Headers({
      "x-forwarded-for": "9.9.9.9, 192.0.2.44",
    });
    expect(extractClientIpFromHeaders(h3, { trustProxy: true })).toBe("192.0.2.44");

    expect(extractClientIpFromHeaders(new Headers())).toBe("127.0.0.1");
  });

  test("verify-email resend gives identical neutral response for missing vs verified emails", async ({
    browser,
  }) => {
    const verifiedUser = await createSyntheticUser("Verified Resend User");
    const ctx1 = await browser.newContext();
    const ctx2 = await browser.newContext();
    const page1 = await ctx1.newPage();
    const page2 = await ctx2.newPage();
    try {
      await page1.clock.install();
      await page1.goto("/verify-email?email=nonexistent-sec@example.test", { waitUntil: "load" });
      const resend1 = page1.locator('[data-testid="verify-resend"]');
      await expect(resend1).toBeVisible();
      for (let i = 0; i < 80; i += 1) {
        if (await resend1.isEnabled()) break;
        await page1.clock.runFor(1000);
      }
      await expect(resend1).toBeEnabled();
      await resend1.click();
      await expect(page1.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
      const missingToast = (await page1.locator("[data-sonner-toast]").first().innerText()).trim();

      await page2.clock.install();
      await page2.goto(`/verify-email?email=${encodeURIComponent(verifiedUser.email)}`, {
        waitUntil: "load",
      });
      const resend2 = page2.locator('[data-testid="verify-resend"]');
      await expect(resend2).toBeVisible();
      for (let i = 0; i < 80; i += 1) {
        if (await resend2.isEnabled()) break;
        await page2.clock.runFor(1000);
      }
      await expect(resend2).toBeEnabled();
      await resend2.click();
      await expect(page2.locator("[data-sonner-toast]").first()).toBeVisible({ timeout: 10_000 });
      const verifiedToast = (await page2.locator("[data-sonner-toast]").first().innerText()).trim();

      expect(missingToast).toBe(verifiedToast);
    } finally {
      await ctx1.close();
      await ctx2.close();
      await removeSyntheticUser(verifiedUser.id);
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

      // Legitimate password still receives EMAIL_NOT_VERIFIED for verification flow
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
