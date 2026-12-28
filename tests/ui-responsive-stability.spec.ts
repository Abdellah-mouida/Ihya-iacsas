import { expect, test } from "@playwright/test";

const VIEWPORTS = [320, 375, 430, 768, 1024, 1280, 1440, 1920] as const;
const LOCALES = ["ar", "en"] as const;
const PUBLIC_ROUTES = [
  "/",
  "/about",
  "/activities",
  "/activities/gatherings",
  "/events",
  "/branches",
  "/contact",
  "/gallery",
] as const;

test.describe("T5: UI Responsive Stability, About Group Portrait & Page Hierarchy", () => {
  test.describe.configure({ timeout: 240_000 });

  test("public pages maintain single H1, zero horizontal overflow, unclipped buttons, and About reuses group portrait across viewports and locales", async ({
    browser,
  }) => {
    for (const locale of LOCALES) {
      for (const width of [320, 768, 1440] as const) {
        const context = await browser.newContext({
          locale: locale === "ar" ? "ar-MA" : "en-US",
          viewport: { width, height: 900 },
        });
        try {
          const page = await context.newPage();

          for (const baseRoute of PUBLIC_ROUTES) {
            const url = locale === "en" ? (baseRoute === "/" ? "/en" : `/en${baseRoute}`) : baseRoute;
            await page.goto(url, { waitUntil: "domcontentloaded" });
            await page.waitForTimeout(150);

            await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
            await expect(page.locator("main h1")).toHaveCount(1);

            const overflow = await page.evaluate(
              () => document.documentElement.scrollWidth > window.innerWidth,
            );
            expect(overflow, `Horizontal overflow on ${url} at ${width}px`).toBe(false);

            // Primary buttons/links must stay within viewport without vertical clipping
            const brokenButtons = await page.evaluate(() => {
              const issues: string[] = [];
              const nodes = document.querySelectorAll<HTMLElement>(
                "main a.rounded-full, main button.rounded-full",
              );
              for (const el of nodes) {
                if (el.closest("[data-testid='open-events-carousel-track'], .overflow-x-auto")) continue;
                const rect = el.getBoundingClientRect();
                if (rect.width === 0 || rect.height === 0) continue;
                if (el.scrollWidth > el.clientWidth + 2) {
                  issues.push(`clipped:${el.textContent?.trim()}`);
                }
                if (rect.right > window.innerWidth + 1 || rect.left < -1) {
                  issues.push(`offscreen:${el.textContent?.trim()}`);
                }
              }
              return issues;
            });
            expect(brokenButtons, `Button issues on ${url} at ${width}px`).toEqual([]);

            if (baseRoute === "/about") {
              const portraitFrame = page.getByTestId("about-group-portrait");
              await expect(portraitFrame).toBeVisible();
              const img = portraitFrame.locator("img").first();
              await expect(img).toBeVisible();
              const src = await img.getAttribute("src");
              expect(src).toContain("group-portrait");
            }
          }
        } finally {
          await context.close();
        }
      }
    }
  });

  test("homepage hero maintains verse visual dominance and low CLS across all 8 responsive widths", async ({
    browser,
  }) => {
    for (const locale of LOCALES) {
      const url = locale === "en" ? "/en" : "/";
      for (const width of VIEWPORTS) {
        const context = await browser.newContext({
          locale: locale === "ar" ? "ar-MA" : "en-US",
          viewport: { width, height: 900 },
        });
        await context.addInitScript(() => {
          (window as Window & { __t5Cls?: number }).__t5Cls = 0;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              const shift = entry as PerformanceEntry & { value?: number; hadRecentInput?: boolean };
              const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime;
              const afterFcp = fcp !== undefined && shift.startTime >= fcp;
              if (!shift.hadRecentInput && afterFcp) {
                (window as Window & { __t5Cls?: number }).__t5Cls =
                  ((window as Window & { __t5Cls?: number }).__t5Cls ?? 0) + (shift.value ?? 0);
              }
            }
          }).observe({ type: "layout-shift", buffered: true });
        });
        try {
          const page = await context.newPage();
          await page.goto(url, { waitUntil: "networkidle" });

          const heroMetrics = await page.evaluate(() => {
            const h1 = document.querySelector("#home h1");
            const verse = document.querySelector("#home [data-testid='hero-verse']");
            if (!h1 || !verse) return null;
            return {
              h1Size: Number.parseFloat(getComputedStyle(h1).fontSize),
              verseSize: Number.parseFloat(getComputedStyle(verse).fontSize),
              verseTag: verse.tagName.toLowerCase(),
              cls: (window as Window & { __t5Cls?: number }).__t5Cls ?? 0,
              overflow: document.documentElement.scrollWidth > window.innerWidth,
            };
          });
          expect(heroMetrics).not.toBeNull();
          expect(heroMetrics!.verseTag).toBe("p");
          expect(heroMetrics!.verseSize).toBeGreaterThan(heroMetrics!.h1Size);
          expect(heroMetrics!.overflow, `Overflow at ${width}px (${locale})`).toBe(false);
          expect(heroMetrics!.cls, `CLS at ${width}px (${locale})`).toBeLessThanOrEqual(0.02);
        } finally {
          await context.close();
        }
      }
    }
  });
});
