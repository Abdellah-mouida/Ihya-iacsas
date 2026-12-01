import { expect, test } from "@playwright/test";

test.describe("16-T11: Site-wide offline/online detection", () => {
  test.describe.configure({ timeout: 90_000 });

  test("shows one deduplicated No internet connection toast, keeps prefetch silent, and shows Back online when restored", async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(() => {
      localStorage.setItem("ihyaa-locale", "en");
      localStorage.setItem("ihyaa-theme", "light");
      document.cookie = "ihyaa-locale=en; path=/";
      document.cookie = "ihyaa-theme=light; path=/";
    });
    const page = await ctx.newPage();

    try {
      await page.goto("/", { waitUntil: "networkidle" });
      // Wait briefly for lazy Toaster mount before simulating offline
      await page.waitForTimeout(1200);

      await ctx.setOffline(true);

      const offlineToast = page.locator('[data-sonner-toast]', {
        hasText: "No internet connection",
      });
      await expect(offlineToast).toHaveCount(1, { timeout: 8_000 });
      await expect(offlineToast.first()).toBeVisible();

      // Trigger silent prefetch + repeated failed fetches while offline -> still only 1 toast
      await page.evaluate(async () => {
        await fetch("/events?_rsc=offline-prefetch", {
          headers: { "next-router-prefetch": "1", purpose: "prefetch" },
        }).catch(() => {});
        await fetch("/api/themes").catch(() => {});
        await fetch("/api/notifications/summary").catch(() => {});
      });

      await page.waitForTimeout(400);
      await expect(offlineToast).toHaveCount(1);

      await ctx.setOffline(false);

      const onlineToast = page.locator('[data-sonner-toast]', {
        hasText: "Back online",
      });
      await expect(onlineToast).toHaveCount(1, { timeout: 8_000 });
      await expect(onlineToast.first()).toBeVisible();
    } finally {
      await ctx.setOffline(false).catch(() => {});
      await ctx.close().catch(() => {});
    }
  });

  test("login form keeps input and displays No internet connection instead of generic error when offline", async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(() => {
      localStorage.setItem("ihyaa-locale", "en");
      localStorage.setItem("ihyaa-theme", "light");
      document.cookie = "ihyaa-locale=en; path=/";
      document.cookie = "ihyaa-theme=light; path=/";
    });
    const page = await ctx.newPage();

    try {
      await page.goto("/login", { waitUntil: "networkidle" });
      await page.waitForTimeout(1200);

      const emailInput = page.locator('[data-testid="login-email-input"]');
      const passwordInput = page.locator('[data-testid="login-password-input"]');
      const submitBtn = page.locator('[data-testid="login-submit-btn"]');

      await emailInput.fill("offline-user@example.test");
      await passwordInput.fill("SecretPass123!");

      await ctx.setOffline(true);
      await submitBtn.click();

      // Inputs must be preserved
      await expect(emailInput).toHaveValue("offline-user@example.test");
      await expect(passwordInput).toHaveValue("SecretPass123!");

      // Inline form error shows No internet connection (not Invalid credentials)
      await expect(page.getByText("No internet connection").first()).toBeVisible({
        timeout: 8_000,
      });
      await expect(page.getByText(/invalid email or password/i)).toHaveCount(0);

      // Single deduplicated toast
      await expect(
        page.locator('[data-sonner-toast]', { hasText: "No internet connection" }),
      ).toHaveCount(1);

      await ctx.setOffline(false);
      await expect(
        page.locator('[data-sonner-toast]', { hasText: "Back online" }).first(),
      ).toBeVisible({ timeout: 8_000 });
    } finally {
      await ctx.setOffline(false).catch(() => {});
      await ctx.close().catch(() => {});
    }
  });

  test("Arabic locale renders localized offline and online toasts", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(() => {
      localStorage.setItem("ihyaa-locale", "ar");
      localStorage.setItem("ihyaa-theme", "light");
      document.cookie = "ihyaa-locale=ar; path=/";
      document.cookie = "ihyaa-theme=light; path=/";
    });
    const page = await ctx.newPage();

    try {
      await page.goto("/", { waitUntil: "networkidle" });
      await page.waitForTimeout(1200);

      await ctx.setOffline(true);
      await expect(
        page.locator('[data-sonner-toast]', { hasText: "لا يوجد اتصال بالإنترنت" }),
      ).toHaveCount(1, { timeout: 8_000 });

      await ctx.setOffline(false);
      await expect(
        page.locator('[data-sonner-toast]', { hasText: "عاد الاتصال بالإنترنت" }),
      ).toHaveCount(1, { timeout: 8_000 });
    } finally {
      await ctx.setOffline(false).catch(() => {});
      await ctx.close().catch(() => {});
    }
  });
});
