import { expect, test } from "@playwright/test";
import sharp from "sharp";

async function sampleHeroShadowDelta(
  page: import("@playwright/test").Page,
): Promise<{ farLuma: number; nearLuma: number; delta: number }> {
  const frameRect = await page
    .locator('#home [data-testid="hero-photo-frame"]')
    .boundingBox();
  expect(frameRect).not.toBeNull();

  const png = await page.screenshot({ fullPage: false });
  const { data, info } = await sharp(png)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const avgPatchLuma = (cx: number, cy: number) => {
    let sum = 0;
    let count = 0;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const px = Math.min(info.width - 1, Math.max(0, Math.round(cx + dx)));
        const py = Math.min(info.height - 1, Math.max(0, Math.round(cy + dy)));
        const idx = (py * info.width + px) * info.channels;
        sum += (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
        count += 1;
      }
    }
    return sum / count;
  };

  // Far background near the hero edge well clear of frame & text
  const farX = Math.min(info.width - 16, Math.round(frameRect!.x + frameRect!.width + 24));
  const farY = Math.max(96, Math.round(frameRect!.y + 24));
  const farLuma = avgPatchLuma(
    farX < frameRect!.x + frameRect!.width ? 16 : farX,
    farY,
  );

  // Sample vertically just below the bottom-center of the splash frame (where drop-shadow projects)
  const centerX = frameRect!.x + frameRect!.width * 0.52;
  const bottomY = frameRect!.y + frameRect!.height;
  let darkestNear = farLuma;
  for (let offset = 2; offset <= 24; offset += 2) {
    const sampleY = bottomY + offset;
    if (sampleY >= info.height - 4) break;
    const luma = avgPatchLuma(centerX, sampleY);
    if (luma < darkestNear) darkestNear = luma;
  }

  return { farLuma, nearLuma: darkestNear, delta: farLuma - darkestNear };
}

test.describe("Hero image load-gated shadow", () => {
  test("precedes the image, has no border/outline, and stays opacity 0 until image loads", async ({
    page,
  }) => {
    let releaseImage!: () => void;
    const imageGate = new Promise<void>((resolve) => {
      releaseImage = resolve;
    });
    let intercepted = false;

    await page.route("**/images/group-portrait-hero*", async (route) => {
      intercepted = true;
      await imageGate;
      await route.continue();
    });

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect.poll(() => intercepted, { timeout: 10_000 }).toBe(true);

    const beforeLoad = await page.evaluate(() => {
      const shadow = document.querySelector<SVGSVGElement>(
        "#home [data-testid='hero-frame-shadow']",
      );
      const photoFrame = document.querySelector<HTMLElement>(
        "#home [data-testid='hero-photo-frame']",
      );
      const img = document.querySelector<HTMLImageElement>(
        "#home img[src*='group-portrait']",
      );
      const shadowPath = shadow?.querySelector("path");
      if (!shadow || !photoFrame || !img || !shadowPath) {
        return null;
      }
      const shadowStyle = getComputedStyle(shadow);
      const frameStyle = getComputedStyle(photoFrame);
      const pathStyle = getComputedStyle(shadowPath);
      const precedesImage =
        Boolean(shadow.compareDocumentPosition(photoFrame) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        Boolean(shadow.compareDocumentPosition(img) & Node.DOCUMENT_POSITION_FOLLOWING);

      return {
        precedesImage,
        shadowZ: Number.parseInt(shadowStyle.zIndex || "0", 10),
        frameZ: Number.parseInt(frameStyle.zIndex || "0", 10),
        shadowBorderWidth: shadowStyle.borderTopWidth,
        shadowOutlineWidth: shadowStyle.outlineWidth,
        frameBorderWidth: frameStyle.borderTopWidth,
        frameOutlineWidth: frameStyle.outlineWidth,
        pathStroke: pathStyle.stroke,
        shadowAnimation: shadowStyle.animationName,
        opacityBeforeLoad: Number.parseFloat(shadowStyle.opacity),
        filter: pathStyle.filter,
      };
    });

    expect(beforeLoad).not.toBeNull();
    expect(beforeLoad!.precedesImage).toBe(true);
    expect(beforeLoad!.shadowZ).toBeLessThan(beforeLoad!.frameZ);
    expect(beforeLoad!.shadowBorderWidth).toBe("0px");
    expect(beforeLoad!.shadowOutlineWidth).toBe("0px");
    expect(beforeLoad!.frameBorderWidth).toBe("0px");
    expect(beforeLoad!.frameOutlineWidth).toBe("0px");
    expect(beforeLoad!.pathStroke).toBe("none");
    expect(beforeLoad!.shadowAnimation).toBe("none");
    expect(beforeLoad!.opacityBeforeLoad).toBe(0);
    expect(beforeLoad!.filter).toContain("drop-shadow");

    releaseImage();

    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const img = document.querySelector<HTMLImageElement>(
              "#home img[src*='group-portrait']",
            );
            const shadow = document.querySelector<SVGSVGElement>(
              "#home [data-testid='hero-frame-shadow']",
            );
            if (!img || !shadow) return { loaded: false, opacity: 0 };
            return {
              loaded: img.complete && img.naturalWidth > 0,
              opacity: Number.parseFloat(getComputedStyle(shadow).opacity),
            };
          }),
        { timeout: 15_000 },
      )
      .toEqual({ loaded: true, opacity: 1 });
  });

  test("renders measurable outer shadow on light & sunset themes and stays active with smaller blur on low-power devices", async ({
    browser,
  }) => {
    for (const theme of ["light", "sunset"] as const) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await ctx.addInitScript((th) => {
        localStorage.setItem("ihyaa-theme", th);
        localStorage.setItem("ihyaa-locale", "en");
        document.cookie = `ihyaa-theme=${th}; path=/`;
        document.cookie = "ihyaa-locale=en; path=/";
      }, theme);
      const page = await ctx.newPage();
      try {
        await page.goto("/", { waitUntil: "load" });
        await expect
          .poll(() =>
            page.evaluate(() => {
              const shadow = document.querySelector<SVGSVGElement>(
                "#home [data-testid='hero-frame-shadow']",
              );
              return shadow ? Number.parseFloat(getComputedStyle(shadow).opacity) : 0;
            }),
          )
          .toBe(1);

        const { delta } = await sampleHeroShadowDelta(page);
        expect(delta, `expected visible outer shadow on ${theme} theme`).toBeGreaterThanOrEqual(6);
      } finally {
        await ctx.close();
      }
    }

    // Low-power mode keeps shadow visible with smaller blur radius
    const lowCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await lowCtx.addInitScript(() => {
      localStorage.setItem("ihyaa-theme", "amoled");
      document.cookie = "ihyaa-theme=amoled; path=/";
      document.documentElement.setAttribute("data-perf", "low");
    });
    const lowPage = await lowCtx.newPage();
    try {
      await lowPage.goto("/", { waitUntil: "load" });
      await lowPage.evaluate(() => {
        document.documentElement.setAttribute("data-perf", "low");
      });
      await expect
        .poll(
          () =>
            lowPage.evaluate(() => {
              const shadow = document.querySelector<SVGSVGElement>(
                "#home [data-testid='hero-frame-shadow']",
              );
              return shadow ? Number.parseFloat(getComputedStyle(shadow).opacity) : 0;
            }),
          { timeout: 10_000 },
        )
        .toBe(1);
      const lowStats = await lowPage.evaluate(() => {
        const shadow = document.querySelector<SVGSVGElement>(
          "#home [data-testid='hero-frame-shadow']",
        );
        const path = shadow?.querySelector("path");
        return {
          opacity: shadow ? Number.parseFloat(getComputedStyle(shadow).opacity) : 0,
          filter: path ? getComputedStyle(path).filter : "",
        };
      });
      expect(lowStats.opacity).toBe(1);
      expect(lowStats.filter).toContain("drop-shadow");
      expect(lowStats.filter).toContain("10px");
    } finally {
      await lowCtx.close();
    }
  });

  test("about wavy activity cards apply strong clipped backdrop blur across themes, locales, and viewports", async ({
    browser,
  }) => {
    const combos = [
      { theme: "light", locale: "ar", width: 320, height: 700 },
      { theme: "sunset", locale: "en", width: 360, height: 800 },
      { theme: "black", locale: "ar", width: 1440, height: 900 },
      { theme: "amoled", locale: "en", width: 2560, height: 1080 },
    ] as const;

    for (const combo of combos) {
      const ctx = await browser.newContext({
        viewport: { width: combo.width, height: combo.height },
      });
      await ctx.addInitScript(
        ({ theme, locale }) => {
          localStorage.setItem("ihyaa-theme", theme);
          localStorage.setItem("ihyaa-locale", locale);
          document.cookie = `ihyaa-theme=${theme}; path=/`;
          document.cookie = `ihyaa-locale=${locale}; path=/`;
          Object.defineProperty(navigator, "hardwareConcurrency", {
            get: () => 8,
            configurable: true,
          });
          Object.defineProperty(navigator, "deviceMemory", {
            get: () => 8,
            configurable: true,
          });
        },
        { theme: combo.theme, locale: combo.locale },
      );
      const page = await ctx.newPage();
      try {
        await page.goto("/", { waitUntil: "domcontentloaded" });
        const card = page.locator('[data-testid="home-activity-card"]').first();
        await card.scrollIntoViewIfNeeded();

        const metrics = await page.evaluate(() => {
          const surface = document.querySelector<HTMLElement>(
            '[data-testid="activity-surface"]',
          );
          if (!surface) return null;
          const cs = getComputedStyle(surface);
          return {
            backdropFilter: cs.backdropFilter || (cs as unknown as { webkitBackdropFilter?: string }).webkitBackdropFilter || "",
            clipPath: cs.clipPath || (cs as unknown as { webkitClipPath?: string }).webkitClipPath || "",
            noOverflow: document.documentElement.scrollWidth <= window.innerWidth,
          };
        });
        expect(metrics).not.toBeNull();
        expect(metrics!.backdropFilter).toContain("blur(24px)");
        expect(metrics!.backdropFilter).toContain("saturate(1.1)");
        expect(metrics!.clipPath).toContain("url(");
        expect(metrics!.noOverflow).toBe(true);
      } finally {
        await ctx.close();
      }
    }

    // Low-power mode reduces card blur to ~10px instead of disabling it
    const lowCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const lowPage = await lowCtx.newPage();
    try {
      await lowPage.goto("/", { waitUntil: "domcontentloaded" });
      await lowPage.evaluate(() => {
        document.documentElement.setAttribute("data-perf", "low");
      });
      const lowBlur = await lowPage.evaluate(() => {
        const surface = document.querySelector<HTMLElement>(
          '[data-testid="activity-surface"]',
        );
        return surface ? getComputedStyle(surface).backdropFilter : "";
      });
      expect(lowBlur).toContain("blur(10px)");
    } finally {
      await lowCtx.close();
    }
  });
});
