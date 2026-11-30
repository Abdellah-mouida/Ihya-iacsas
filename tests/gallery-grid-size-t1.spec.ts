import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";

import { toGalleryThumbUrl } from "../src/lib/gallery-date-groups";
import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("Gallery thumbnail size T1");
const prisma = new PrismaClient();

test.describe("19-T1: Gallery bigger square thumbnails & 2-col phone layout", () => {
  test.describe.configure({ timeout: 120_000 });

  test("unit: toGalleryThumbUrl requests 480px normal and 360px low-power Cloudinary squares", () => {
    const sample = "https://res.cloudinary.com/demo/image/upload/v1/ihyaa/sample.jpg";
    expect(toGalleryThumbUrl(sample, false)).toContain("w_480,h_480");
    expect(toGalleryThumbUrl(sample, true)).toContain("w_360,h_360");
  });

  test("desktop/tablet tiles stay 200-300px square, phones use 2 columns with zero horizontal scroll at 320/360/390px, and PhotoZoom navigates", async ({
    browser,
  }) => {
    const marker = `t1-grid-${Date.now()}`;
    const now = Date.now();
    await prisma.galleryPhoto.createMany({
      data: Array.from({ length: 6 }, (_, idx) => ({
        imageUrl: "/images/prayer.jpg",
        captionAr: `${marker}-${idx}`,
        captionEn: `${marker}-${idx}`,
        imageWidth: 1280,
        imageHeight: 960,
        createdAt: new Date(now - idx * 1000),
      })),
    });

    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(() => {
      localStorage.setItem("ihyaa-locale", "en");
      localStorage.setItem("ihyaa-theme", "light");
      document.cookie = "ihyaa-locale=en; path=/";
      document.cookie = "ihyaa-theme=light; path=/";
    });
    const page = await ctx.newPage();

    try {
      await page.goto("/gallery", { waitUntil: "domcontentloaded" });
      const wall = page.locator('[data-testid="phone-gallery-root"]');
      await expect(wall).toBeVisible({ timeout: 20_000 });
      await expect(page.locator('[data-testid="gallery-date-group"]').first()).toBeVisible();

      const firstGroupCards = page
        .locator('[data-testid="gallery-date-group"]')
        .first()
        .locator("button[data-gallery-card]");
      await expect(firstGroupCards.first()).toBeVisible({ timeout: 15_000 });

      // Desktop (1280px) & Tablet (768px): 200-300px square tiles
      for (const width of [1280, 768]) {
        await page.setViewportSize({ width, height: 900 });
        const boxes = await firstGroupCards.evaluateAll((els) =>
          els.slice(0, 4).map((el) => {
            const r = el.getBoundingClientRect();
            return { w: r.width, h: r.height };
          }),
        );
        for (const box of boxes) {
          expect(box.w).toBeGreaterThanOrEqual(200);
          expect(box.w).toBeLessThanOrEqual(300.5);
          expect(Math.abs(box.w - box.h)).toBeLessThanOrEqual(2);
        }
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
      }

      // Phones (320, 360, 390): 2 columns per row, ~160-185px at 360/390, zero horizontal scroll
      for (const width of [390, 360, 320]) {
        await page.setViewportSize({ width, height: 844 });
        const boxes = await firstGroupCards.evaluateAll((els) =>
          els.slice(0, 3).map((el) => {
            const r = el.getBoundingClientRect();
            return { x: r.left, y: r.top, w: r.width, h: r.height };
          }),
        );
        expect(boxes.length).toBeGreaterThanOrEqual(3);
        // First two tiles sit on row 1, third tile wraps to row 2
        expect(Math.abs(boxes[0].y - boxes[1].y)).toBeLessThanOrEqual(2);
        expect(boxes[2].y).toBeGreaterThan(boxes[0].y + 20);
        if (width >= 360) {
          expect(boxes[0].w).toBeGreaterThanOrEqual(155);
          expect(boxes[0].w).toBeLessThanOrEqual(190);
        }
        expect(Math.abs(boxes[0].w - boxes[0].h)).toBeLessThanOrEqual(2);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
      }

      // SmoothImage + PhotoZoom viewer navigation preserved
      await firstGroupCards.first().click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await dialog.locator('[data-testid="photo-zoom-next"]').click();
      await expect(dialog.getByRole("img")).toHaveAttribute("alt", /.+/);
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
    } finally {
      await ctx.close();
      await prisma.galleryPhoto.deleteMany({
        where: { captionEn: { startsWith: marker } },
      });
      await prisma.$disconnect();
    }
  });
});
