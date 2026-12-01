import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";

import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("AlbumStack T2");
const prisma = new PrismaClient();

test.describe("19-T2: AlbumStack layered cards, RTL mirroring, low-power, and query previewPhotos", () => {
  test.describe.configure({ timeout: 120_000 });

  test("renders cover in front (DOM & z-order), decreasing back layer opacities, exact link target, RTL mirrored offsets, fewer/empty states, and low-power 2 back layers", async ({
    browser,
  }) => {
    const suffix = `${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    const photos = await Promise.all(
      [0, 1, 2, 3, 4].map((idx) =>
        prisma.galleryPhoto.create({
          data: {
            imageUrl: idx % 2 === 0 ? "/images/prayer.jpg" : "/images/gathering.jpg",
            captionAr: `T2-${suffix}-${idx}`,
            captionEn: `T2-${suffix}-${idx}`,
            imageWidth: 1200,
            imageHeight: 900,
          },
          select: { id: true },
        }),
      ),
    );

    const slugFull = `t2-full-${suffix}`;
    const slugTwo = `t2-two-${suffix}`;
    const slugEmpty = `t2-empty-${suffix}`;

    const fullAlbum = await prisma.album.create({
      data: {
        slug: slugFull,
        nameAr: `ألبوم كامل ${suffix}`,
        nameEn: `Full Album ${suffix}`,
        published: true,
        sortOrder: 0,
        coverPhotoId: photos[0].id,
        photos: {
          create: photos.map((p, idx) => ({ photoId: p.id, position: idx })),
        },
      },
      select: { id: true },
    });

    const twoAlbum = await prisma.album.create({
      data: {
        slug: slugTwo,
        nameAr: `ألبوم ثنائي ${suffix}`,
        nameEn: `Two Album ${suffix}`,
        published: true,
        sortOrder: 1,
        coverPhotoId: photos[0].id,
        photos: {
          create: [
            { photoId: photos[0].id, position: 0 },
            { photoId: photos[1].id, position: 1 },
          ],
        },
      },
      select: { id: true },
    });

    const emptyAlbum = await prisma.album.create({
      data: {
        slug: slugEmpty,
        nameAr: `ألبوم فارغ ${suffix}`,
        nameEn: `Empty Album ${suffix}`,
        published: true,
        sortOrder: 2,
      },
      select: { id: true },
    });

    try {
      // 1. LTR (English) normal mode
      const ltrCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      await ltrCtx.addInitScript(() => {
        Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, get: () => 8 });
        Object.defineProperty(navigator, "deviceMemory", { configurable: true, get: () => 8 });
        localStorage.setItem("ihyaa-locale", "en");
        localStorage.setItem("ihyaa-theme", "light");
        document.cookie = "ihyaa-locale=en; path=/";
        document.cookie = "ihyaa-theme=light; path=/";
      });
      const ltrPage = await ltrCtx.newPage();

      let ltrBackOffsets: number[] = [];
      try {
        await ltrPage.goto("/gallery?view=albums", { waitUntil: "domcontentloaded" });
        const fullCard = ltrPage.locator(`[data-testid="album-card-${slugFull}"]`);
        await expect(fullCard).toBeVisible({ timeout: 20_000 });
        await expect(fullCard).toHaveAttribute("data-low-power", "false", { timeout: 10_000 });
        await expect(fullCard).toHaveAttribute("href", `/gallery/albums/${slugFull}`);

        const layers = await fullCard.evaluate((card) => {
          const all = Array.from(card.querySelectorAll<HTMLElement>("[data-stack-layer]"));
          const coverEl = card.querySelector<HTMLElement>('[data-stack-layer="cover"]');
          const coverRect = coverEl?.getBoundingClientRect();
          return all.map((el) => {
            const style = getComputedStyle(el);
            const rect = el.getBoundingClientRect();
            const m = new DOMMatrixReadOnly(style.transform === "none" ? undefined : style.transform);
            return {
              kind: el.dataset.stackLayer,
              depth: Number(el.dataset.stackDepth),
              z: Number(style.zIndex || 0),
              opacity: Number(style.opacity),
              tx: m.m41,
              ty: m.m42,
              dxFromCover: coverRect ? rect.left - coverRect.left : 0,
            };
          });
        });

        // 3 back layers + 1 cover layer (last in DOM)
        expect(layers).toHaveLength(4);
        expect(layers[layers.length - 1].kind).toBe("cover");
        expect(layers[layers.length - 1].depth).toBe(0);
        expect(layers[layers.length - 1].opacity).toBeCloseTo(1, 2);

        const maxBackZ = Math.max(...layers.slice(0, 3).map((l) => l.z));
        expect(layers[layers.length - 1].z).toBeGreaterThan(maxBackZ);

        // Decreasing opacities from front (depth 1) to deepest (depth 3)
        const byDepth = [...layers].sort((a, b) => a.depth - b.depth);
        expect(byDepth[0].opacity).toBeGreaterThan(byDepth[1].opacity);
        expect(byDepth[1].opacity).toBeGreaterThan(byDepth[2].opacity);
        expect(byDepth[2].opacity).toBeGreaterThan(byDepth[3].opacity);

        // LTR shifts back cards toward right (+x = end) and up (-y)
        ltrBackOffsets = byDepth.slice(1).map((l) => l.tx);
        for (const l of byDepth.slice(1)) {
          expect(l.tx).toBeGreaterThan(0);
          expect(l.ty).toBeLessThan(0);
        }

        // Two-photo album draws 1 back layer + 1 cover
        await expect(
          ltrPage.locator(`[data-testid="album-card-${slugTwo}"] [data-stack-layer="back"]`),
        ).toHaveCount(1);

        // Empty album draws neutral placeholder stack
        await expect(
          ltrPage.locator(`[data-testid="album-card-${slugEmpty}"] [data-stack-layer="back"]`),
        ).toHaveCount(2);

        // 320px zero horizontal scroll
        await ltrPage.setViewportSize({ width: 320, height: 760 });
        expect(
          await ltrPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
      } finally {
        await ltrCtx.close();
      }

      // 2. RTL (Arabic) mirrors the horizontal offset
      const rtlCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      await rtlCtx.addInitScript(() => {
        Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, get: () => 8 });
        Object.defineProperty(navigator, "deviceMemory", { configurable: true, get: () => 8 });
        localStorage.setItem("ihyaa-locale", "ar");
        localStorage.setItem("ihyaa-theme", "light");
        document.cookie = "ihyaa-locale=ar; path=/";
        document.cookie = "ihyaa-theme=light; path=/";
      });
      const rtlPage = await rtlCtx.newPage();
      try {
        await rtlPage.goto("/gallery?view=albums", { waitUntil: "domcontentloaded" });
        const fullCard = rtlPage.locator(`[data-testid="album-card-${slugFull}"]`);
        await expect(fullCard).toBeVisible({ timeout: 20_000 });
        await expect(fullCard).toHaveAttribute("data-low-power", "false", { timeout: 10_000 });
        const rtlTx = await fullCard.evaluate((card) => {
          return Array.from(card.querySelectorAll<HTMLElement>('[data-stack-layer="back"]'))
            .sort((a, b) => Number(a.dataset.stackDepth) - Number(b.dataset.stackDepth))
            .map((el) => {
              const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
              return m.m41;
            });
        });
        expect(rtlTx).toHaveLength(ltrBackOffsets.length);
        for (let i = 0; i < rtlTx.length; i++) {
          expect(rtlTx[i]).toBeLessThan(0);
          expect(Math.abs(rtlTx[i] + ltrBackOffsets[i])).toBeLessThan(1.5);
        }
      } finally {
        await rtlCtx.close();
      }

      // 3. Low-power mode renders max 2 back layers and disables hover fan
      const lowCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      await lowCtx.addInitScript(() => {
        Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, get: () => 2 });
        Object.defineProperty(navigator, "deviceMemory", { configurable: true, get: () => 2 });
        localStorage.setItem("ihyaa-locale", "en");
        localStorage.setItem("ihyaa-theme", "light");
        document.cookie = "ihyaa-locale=en; path=/";
        document.cookie = "ihyaa-theme=light; path=/";
      });
      const lowPage = await lowCtx.newPage();
      try {
        await lowPage.goto("/gallery?view=albums", { waitUntil: "domcontentloaded" });
        const fullCard = lowPage.locator(`[data-testid="album-card-${slugFull}"]`);
        await expect(fullCard).toHaveAttribute("data-low-power", "true", { timeout: 15_000 });
        await expect(fullCard.locator('[data-stack-layer="back"]')).toHaveCount(2);
      } finally {
        await lowCtx.close();
      }
    } finally {
      await prisma.album.deleteMany({
        where: { id: { in: [fullAlbum.id, twoAlbum.id, emptyAlbum.id] } },
      });
      await prisma.galleryPhoto.deleteMany({
        where: { id: { in: photos.map((p) => p.id) } },
      });
      await prisma.$disconnect();
    }
  });
});
