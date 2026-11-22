import { expect, test } from "@playwright/test";

test.describe("16-T4: Low-Power Gallery DriftColumns, 3-Tier MorphSlider & PhotoZoom", () => {
  test.describe.configure({ timeout: 120_000 });

  test("under 6x CPU throttle + hardwareConcurrency=2 + data-perf=low, DriftColumns drifts, MorphSlider canvas renders at low tier, and PhotoZoom opens centered within 2px", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, get: () => 2 });
      Object.defineProperty(navigator, "deviceMemory", { configurable: true, get: () => 2 });
      localStorage.setItem("ihyaa-locale", "en");
      localStorage.setItem("ihyaa-theme", "light");
      document.cookie = "ihyaa-locale=en; path=/";
      document.cookie = "ihyaa-theme=light; path=/";
    });

    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });

    try {
      // 1. /gallery under low-power profile
      await page.goto("/gallery", { waitUntil: "domcontentloaded" });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.getAttribute("data-perf")))
        .toBe("low");

      const wall = page.locator('[data-rb="DriftColumns"]');
      await expect(wall).toBeVisible({ timeout: 20_000 });
      await expect(wall).toHaveAttribute("data-static", "false", { timeout: 15_000 });
      await expect(wall.locator('[data-testid="gallery-drifting-viewport"]')).toBeVisible({
        timeout: 15_000,
      });

      // Low tier enforces 2 columns even at 1280px, <= 12 primary tiles per column, no mask-image, content-visibility: auto
      const colStats = await wall.evaluate((el) => {
        const viewport = el.querySelector('[data-testid="gallery-drifting-viewport"]') as HTMLElement | null;
        const cols = [...el.querySelectorAll(".drift-columns__col")];
        const firstHalfTiles = cols.map(
          (c) => c.querySelector(".drift-columns__half")?.querySelectorAll("[data-gallery-card]").length ?? 0,
        );
        const firstTile = el.querySelector(".drift-columns__tile") as HTMLElement | null;
        const vpCs = viewport ? getComputedStyle(viewport) : null;
        const tileCs = firstTile ? getComputedStyle(firstTile) : null;
        return {
          colCount: cols.length,
          firstHalfTiles,
          maskImage: vpCs?.maskImage || vpCs?.webkitMaskImage || "none",
          contentVisibility: tileCs?.contentVisibility || "",
        };
      });
      expect(colStats.colCount).toBe(2);
      for (const n of colStats.firstHalfTiles) {
        expect(n).toBeGreaterThan(0);
        expect(n).toBeLessThanOrEqual(12);
      }
      expect(colStats.maskImage).toBe("none");
      expect(colStats.contentVisibility).toBe("auto");

      // Track transform actually changes over time (columns drift)
      const track = wall.locator(".drift-columns__track").first();
      const t1 = await track.evaluate((el) => getComputedStyle(el).transform);
      await page.waitForTimeout(700);
      const t2 = await track.evaluate((el) => getComputedStyle(el).transform);
      expect(t2).not.toBe(t1);

      // PhotoZoom opens from DriftColumns card with center within 2px of viewport center
      // Focusing/hovering pauses drift so pointer click lands cleanly (just like real pointer interaction)
      const firstCard = wall.locator("button[data-gallery-card]").first();
      await firstCard.focus();
      await firstCard.click();
      const dialog = page.getByRole("dialog", { name: "Expanded photo view" });
      await expect(dialog).toBeVisible({ timeout: 10_000 });
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const frame = document.querySelector('[data-testid="photo-zoom-frame"]') as HTMLElement | null;
              if (!frame) return false;
              const r = frame.getBoundingClientRect();
              return (
                Math.abs(r.left + r.width / 2 - window.innerWidth / 2) <= 2 &&
                Math.abs(r.top + r.height / 2 - window.innerHeight / 2) <= 2
              );
            }),
          { timeout: 5_000 },
        )
        .toBe(true);

      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0, { timeout: 5_000 });

      // 2. Home page MorphSlider under low-power profile
      await page.goto("/", { waitUntil: "domcontentloaded" });
      const gallerySection = page.locator("main #gallery");
      await gallerySection.scrollIntoViewIfNeeded();

      const slider = gallerySection.locator('[data-rb="MorphSlider"]');
      await expect(slider).toBeVisible({ timeout: 20_000 });
      await expect(slider).toHaveAttribute("data-morph-mode", "webgl");
      await expect(slider).toHaveAttribute("data-morph-tier", "low");

      const canvas = slider.locator("canvas.morph-slider-canvas");
      await expect(canvas).toBeVisible({ timeout: 15_000 });

      const canvasMetrics = await canvas.evaluate((el) => {
        const c = el as HTMLCanvasElement;
        const r = c.getBoundingClientRect();
        return {
          bufW: c.width,
          bufH: c.height,
          cssW: r.width,
          cssH: r.height,
        };
      });
      expect(canvasMetrics.bufW).toBeGreaterThan(0);
      expect(canvasMetrics.bufH).toBeGreaterThan(0);
      expect(canvasMetrics.bufW).toBeLessThanOrEqual(Math.ceil(canvasMetrics.cssW * 0.55) + 2);

      // Advance slide works and PhotoZoom opens centered within 2px on home MorphSlider too
      await slider.locator("button.morph-slider-btn").last().click();
      await page.waitForTimeout(600);
      await slider.locator(".morph-slider-stage").click();
      await expect(dialog).toBeVisible({ timeout: 10_000 });
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const frame = document.querySelector('[data-testid="photo-zoom-frame"]') as HTMLElement | null;
              if (!frame) return false;
              const r = frame.getBoundingClientRect();
              return (
                Math.abs(r.left + r.width / 2 - window.innerWidth / 2) <= 2 &&
                Math.abs(r.top + r.height / 2 - window.innerHeight / 2) <= 2
              );
            }),
          { timeout: 5_000 },
        )
        .toBe(true);
    } finally {
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 }).catch(() => {});
      await context.close();
    }
  });
});
