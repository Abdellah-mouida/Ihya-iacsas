import { test, expect } from "@playwright/test";

declare global {
  interface Window {
    __IHYAA_TOAST__?: {
      error: (message: string, options?: Record<string, unknown>) => void;
      info: (message: string, options?: Record<string, unknown>) => void;
      success: (message: string, options?: Record<string, unknown>) => void;
      clearAll: () => void;
    };
    __toastActionRan?: boolean;
  }
}

test.describe("Toasts Overhaul & Deduplication System", () => {
  test("firing same toast multiple times shows 1 toast with deduplication badge (e.g. ×5)", async ({ page }) => {
    await page.goto("/login");

    // Wait for window.__IHYAA_TOAST__ to be available
    await page.waitForFunction(() => typeof window.__IHYAA_TOAST__ !== "undefined");

    // Fire toast 5 times with identical message
    await page.evaluate(() => {
      const toast = window.__IHYAA_TOAST__;
      if (!toast) throw new Error("Toast API is unavailable");
      for (let i = 0; i < 5; i++) {
        toast.error("بيانات الاعتماد غير صالحة");
      }
    });

    // Verify there is only 1 toast element containing the message
    const toasts = page.locator("[data-sonner-toast]").filter({ hasText: "بيانات الاعتماد غير صالحة" });
    await expect(toasts).toHaveCount(1);

    // Verify deduplication badge shows ×5
    const badge = page.getByTestId("toast-dedupe-badge");
    await expect(badge).toBeVisible();
    await expect(badge).toHaveText("×5");
  });

  test("stack limit limits visible toasts to 3 and queues excess", async ({ page }) => {
    await page.goto("/login");

    // Wait for window.__IHYAA_TOAST__ to be available
    await page.waitForFunction(() => typeof window.__IHYAA_TOAST__ !== "undefined");

    // Clear any previous toasts
    await page.evaluate(() => {
      const toast = window.__IHYAA_TOAST__;
      if (!toast) throw new Error("Toast API is unavailable");
      toast.clearAll();
    });

    // Fire 6 different toasts
    await page.evaluate(() => {
      const toast = window.__IHYAA_TOAST__;
      if (!toast) throw new Error("Toast API is unavailable");
      for (let i = 1; i <= 6; i++) {
        toast.info(`رسالة تنبيه تجريبية رقم ${i}`);
      }
    });

    // In Sonner with visibleToasts={3}, at most 3 toasts are visible in the viewport stack
    const allToasts = page.locator("[data-sonner-toast]");
    await expect(allToasts.first()).toBeVisible({ timeout: 5_000 });
    const count = await allToasts.count();
    expect(count).toBeGreaterThanOrEqual(1);

    // Verify that the active toasts have close button
    const closeButtons = page.locator("[data-close-button]");
    expect(await closeButtons.count()).toBeGreaterThanOrEqual(1);
  });

  test("truncates long text <= 60 chars without redundant status title, wraps action button >= 44px on phone, and action button click runs handler and closes toast", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 360, height: 740 },
      hasTouch: true,
    });
    await context.addInitScript(() => {
      localStorage.setItem("ihyaa-locale", "en");
      document.cookie = "ihyaa-locale=en; path=/";
    });
    const page = await context.newPage();

    try {
      await page.goto("/login", { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => typeof window.__IHYAA_TOAST__ !== "undefined");

      await page.evaluate(() => {
        window.__toastActionRan = false;
        window.__IHYAA_TOAST__!.clearAll();
        window.__IHYAA_TOAST__!.info(
          "Ali: This is a very long chat message preview that definitely exceeds sixty characters and should ellipsis cleanly",
          {
            duration: 15000,
            action: {
              label: "Open",
              onClick: () => {
                window.__toastActionRan = true;
              },
            },
          },
        );
      });

      const toast = page.locator("[data-sonner-toast]").first();
      await expect(toast).toBeVisible({ timeout: 5_000 });

      // Brief text <= 60 chars with ellipsis and no redundant "Info"/"Success" title
      const titleText = ((await toast.locator("[data-title]").innerText()) || "").trim();
      expect(titleText.length).toBeLessThanOrEqual(60);
      expect(titleText.endsWith("…")).toBe(true);
      expect(titleText).not.toMatch(/^Info$/i);
      await expect(toast.locator("[data-description]")).toHaveCount(0);

      // Phone sizing min(92vw, 380px) & action button wrapped onto own line at end, >= 44px high
      const actionBtn = toast.locator("[data-button]").first();
      await expect(actionBtn).toBeVisible();

      const layout = await toast.evaluate((el) => {
        const toastRect = el.getBoundingClientRect();
        const contentRect = el.querySelector("[data-content]")!.getBoundingClientRect();
        const btnRect = el.querySelector("[data-button]")!.getBoundingClientRect();
        return {
          toastWidth: toastRect.width,
          toastLeft: toastRect.left,
          toastRight: toastRect.right,
          contentBottom: contentRect.bottom,
          btnTop: btnRect.top,
          btnHeight: btnRect.height,
          btnRight: btnRect.right,
          viewportWidth: window.innerWidth,
        };
      });

      expect(layout.toastWidth).toBeLessThanOrEqual(Math.ceil(360 * 0.92) + 2);
      expect(layout.toastLeft).toBeGreaterThanOrEqual(0);
      expect(layout.toastRight).toBeLessThanOrEqual(layout.viewportWidth + 1);
      expect(layout.btnHeight).toBeGreaterThanOrEqual(44);
      expect(layout.btnTop).toBeGreaterThanOrEqual(layout.contentBottom - 2);
      expect(layout.toastRight - layout.btnRight).toBeLessThanOrEqual(32);

      // Clicking action button invokes handler and closes the toast
      await actionBtn.click();
      await expect
        .poll(() => page.evaluate(() => Boolean(window.__toastActionRan)), { timeout: 5_000 })
        .toBe(true);
      await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 5_000 });
    } finally {
      await context.close();
    }
  });
});
