import { expect, test } from "@playwright/test";

const VIEWPORTS = [320, 375, 430, 768, 1024, 1280, 1440, 1920] as const;
const LOCALES = ["ar", "en"] as const;

test.describe("Responsive Navbar Redesign & Button Stability", () => {
  test.describe.configure({ timeout: 240_000 });

  test("navbar prevents overflow, auth compression, and clipping across all breakpoints in AR RTL & EN LTR", async ({
    browser,
  }) => {
    for (const locale of LOCALES) {
      const url = locale === "en" ? "/en" : "/";
      for (const width of VIEWPORTS) {
        const context = await browser.newContext({
          locale: locale === "ar" ? "ar-MA" : "en-US",
          viewport: { width, height: 900 },
        });
        try {
          const page = await context.newPage();
          await page.goto(url, { waitUntil: "domcontentloaded" });
          await page.waitForTimeout(150);

          const nav = page.locator("header nav").first();
          await expect(nav).toBeVisible();

          // 1. No horizontal overflow
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth,
          );
          expect(overflow, `No horizontal overflow at ${width}px (${locale})`).toBe(false);

          // 2. Nav stays single-row (height <= 76px) and inside viewport
          const navBox = await nav.boundingBox();
          expect(navBox).not.toBeNull();
          expect(navBox!.height, `Single-row nav height at ${width}px (${locale})`).toBeLessThanOrEqual(76);
          expect(navBox!.x).toBeGreaterThanOrEqual(0);
          expect(navBox!.x + navBox!.width).toBeLessThanOrEqual(width + 1);

          if (width >= 1024) {
            // Desktop: navigation bar has zero internal overflow or overlap with controls
            const layoutMetrics = await nav.evaluate((navEl) => {
              const ul = navEl.querySelector("ul");
              const searchBtn = navEl.querySelector("[data-testid='navbar-search-btn']");
              const brandLink = navEl.querySelector("a[href]");
              if (!ul || !searchBtn || !brandLink) return null;
              const ur = ul.getBoundingClientRect();
              const sr = searchBtn.getBoundingClientRect();
              const br = brandLink.getBoundingClientRect();
              const overlaps = (a: DOMRect, b: DOMRect) =>
                a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
              return {
                ulScrollWidth: ul.scrollWidth,
                ulClientWidth: ul.clientWidth,
                overlapsSearch: overlaps(ur, sr),
                overlapsBrand: overlaps(ur, br),
              };
            });
            expect(layoutMetrics).not.toBeNull();
            expect(layoutMetrics!.ulScrollWidth, `Nav list overflow at ${width}px (${locale})`).toBeLessThanOrEqual(
              layoutMetrics!.ulClientWidth + 1,
            );
            expect(layoutMetrics!.overlapsSearch, `Nav list overlaps search at ${width}px (${locale})`).toBe(false);
            expect(layoutMetrics!.overlapsBrand, `Nav list overlaps brand at ${width}px (${locale})`).toBe(false);

            // Desktop: auth buttons visible, single line, comfortable height (>= 36px), never cramped
            const loginBtn = page.getByTestId("navbar-login-btn");
            const signupBtn = page.getByTestId("navbar-signup-btn");
            await expect(loginBtn).toBeVisible();
            await expect(signupBtn).toBeVisible();

            for (const [label, btn] of [
              ["login", loginBtn],
              ["signup", signupBtn],
            ] as const) {
              const metrics = await btn.evaluate((el) => {
                const r = el.getBoundingClientRect();
                const cs = getComputedStyle(el);
                return {
                  width: r.width,
                  height: r.height,
                  scrollWidth: el.scrollWidth,
                  clientWidth: el.clientWidth,
                  lineHeight: Number.parseFloat(cs.lineHeight) || 20,
                };
              });
              expect(metrics.height, `${label} height at ${width}px (${locale})`).toBeGreaterThanOrEqual(36);
              expect(metrics.height, `${label} single line at ${width}px (${locale})`).toBeLessThanOrEqual(48);
              expect(metrics.scrollWidth, `${label} no clipped text at ${width}px (${locale})`).toBeLessThanOrEqual(
                metrics.clientWidth + 1,
              );
            }

            // Compact globe + AR/EN code language switcher
            const langBtn = page.getByTestId("language-switcher-btn").first();
            await expect(langBtn).toBeVisible();
            await expect(langBtn).toContainText(locale === "ar" ? "AR" : "EN");
            await expect(langBtn).toHaveAttribute("aria-label", /.+/);
          }

          if (width >= 1024 && width < 1536) {
            // Medium & standard desktop (1024..1440): More menu houses secondary links cleanly and closes with Escape
            const moreBtn = page.getByTestId("navbar-more-btn");
            await expect(moreBtn).toBeVisible();
            await moreBtn.click();
            const moreMenu = page.getByTestId("navbar-more-menu");
            await expect(moreMenu).toBeVisible();
            await expect(moreMenu.locator('a[href*="/about"]')).toBeVisible();
            await expect(moreMenu.locator('a[href*="/activities"]')).toBeVisible();
            await expect(moreMenu.locator('a[href*="/branches"]')).toBeVisible();
            await expect(moreMenu.locator('a[href*="/contact"]')).toBeVisible();

            const menuBox = await moreMenu.boundingBox();
            expect(menuBox).not.toBeNull();
            expect(menuBox!.x).toBeGreaterThanOrEqual(0);
            expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(width + 1);

            await page.keyboard.press("Escape");
            await expect(moreMenu).not.toBeVisible();
          }

          if (width >= 1536) {
            // Ultra-wide desktop: full inline navigation visible without More button
            await expect(page.getByTestId("navbar-more-btn")).not.toBeVisible();
            await expect(nav.locator('ul a[href*="/branches"]')).toBeVisible();
            await expect(nav.locator('ul a[href*="/contact"]')).toBeVisible();
          }

          if (width < 1024) {
            // Mobile & tablet: clean trigger opens drawer, closes with Escape
            const menuBtn = page.getByTestId("navbar-mobile-menu-btn");
            await expect(menuBtn).toBeVisible();
            await menuBtn.click();
            const drawer = page.getByTestId("navbar-mobile-drawer");
            await expect(drawer).toBeVisible();
            const drawerOverflow = await drawer.evaluate(
              (el) => el.scrollWidth > el.clientWidth + 1,
            );
            expect(drawerOverflow, `Drawer overflow at ${width}px (${locale})`).toBe(false);
            await page.keyboard.press("Escape");
            await expect(drawer).not.toBeVisible();
          }
        } finally {
          await context.close();
        }
      }
    }
  });
});
