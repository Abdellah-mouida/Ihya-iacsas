import crypto from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { groupGalleryPhotosByDate } from "../src/lib/gallery-date-groups";
import { TERMS_VERSION } from "../src/lib/terms";
import { assertDevBranchDatabase } from "./helpers/dev-guard";
import { createRuntimeTestPassword } from "./helpers/synthetic-user";

assertDevBranchDatabase("Phone gallery & albums T4");

const prisma = new PrismaClient();

async function createUserWithRole(role: "ADMIN" | "MODERATOR" | "USER") {
  const suffix = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const email = `t4-${role.toLowerCase()}-${suffix}@example.test`;
  const password = createRuntimeTestPassword();
  const user = await prisma.user.create({
    data: {
      email,
      name: `T4 ${role} ${suffix.slice(-4)}`,
      passwordHash: await bcrypt.hash(password, 6),
      role,
      emailVerified: new Date(),
      onboardingCompletedAt: new Date(),
      termsAcceptedAt: new Date(),
      termsVersion: TERMS_VERSION,
      sessionVersion: 1,
      city: "Rabat",
      age: 24,
      locale: "en",
      theme: "light",
    },
    select: { id: true },
  });
  return { id: user.id, email, password };
}

async function loginPage(
  browser: Browser,
  email: string,
  password: string,
  viewport = { width: 1280, height: 800 },
) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(() => {
    localStorage.setItem("ihyaa-locale", "en");
    localStorage.setItem("ihyaa-theme", "light");
    document.cookie = "ihyaa-locale=en; path=/";
    document.cookie = "ihyaa-theme=light; path=/";
  });
  const page: Page = await ctx.newPage();
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.fill('[data-testid="login-email-input"]', email);
  await page.fill('[data-testid="login-password-input"]', password);
  await page.click('[data-testid="login-submit-btn"]');
  await page.waitForURL((u) => !u.pathname.includes("/login"), { timeout: 20_000 });
  return { ctx, page };
}

test.describe("18-T4: Phone-style gallery, date grouping, PhotoZoom navigation, and Albums", () => {
  test.describe.configure({ timeout: 180_000 });

  test("unit: groupGalleryPhotosByDate orders Today, Yesterday, weekday, and Month+Year groups newest first", () => {
    const now = new Date(2026, 10, 30, 15, 0, 0); // Mon Nov 30, 2026
    const items = [
      { id: "p-today", imageUrl: "/a.jpg", imageWidth: 400, imageHeight: 400, captionAr: null, captionEn: "Today", createdAt: new Date(2026, 10, 30, 10, 0).toISOString() },
      { id: "p-yest", imageUrl: "/b.jpg", imageWidth: 400, imageHeight: 400, captionAr: null, captionEn: "Yesterday", createdAt: new Date(2026, 10, 29, 10, 0).toISOString() },
      { id: "p-week", imageUrl: "/c.jpg", imageWidth: 400, imageHeight: 400, captionAr: null, captionEn: "Weekday", createdAt: new Date(2026, 10, 26, 10, 0).toISOString() },
      { id: "p-old", imageUrl: "/d.jpg", imageWidth: 400, imageHeight: 400, captionAr: null, captionEn: "OlderMonth", createdAt: new Date(2026, 8, 12, 10, 0).toISOString() },
    ];
    const groups = groupGalleryPhotosByDate(items, {
      locale: "en",
      todayLabel: "Today",
      yesterdayLabel: "Yesterday",
      now,
    });
    expect(groups.map((g) => g.label)).toEqual([
      "Today",
      "Yesterday",
      "Thursday",
      "September 2026",
    ]);
    expect(groups.map((g) => g.items[0].id)).toEqual(["p-today", "p-yest", "p-week", "p-old"]);
  });

  test("moderator creates & publishes album, PhotoZoom navigates prev/next, /api/v1 hides drafts, and USER is denied", async ({
    browser,
    request,
  }) => {
    const now = Date.now();
    const marker = `T4Gallery_${now}`;
    const photoA = await prisma.galleryPhoto.create({
      data: {
        imageUrl: "/images/prayer.jpg",
        captionAr: `${marker} حديث`,
        captionEn: `${marker} Newest`,
        imageWidth: 1280,
        imageHeight: 960,
        createdAt: new Date(now),
      },
    });
    const photoB = await prisma.galleryPhoto.create({
      data: {
        imageUrl: "/images/gathering.jpg",
        captionAr: `${marker} أمس`,
        captionEn: `${marker} Yesterday`,
        imageWidth: 1280,
        imageHeight: 960,
        createdAt: new Date(now - 24 * 60 * 60 * 1000),
      },
    });

    const createdUserIds: string[] = [];
    const createdAlbumIds: string[] = [];

    try {
      const mod = await createUserWithRole("MODERATOR");
      const regular = await createUserWithRole("USER");
      createdUserIds.push(mod.id, regular.id);

      // 1. USER is denied /admin/gallery
      const { ctx: userCtx, page: userPage } = await loginPage(
        browser,
        regular.email,
        regular.password,
      );
      try {
        await userPage.goto("/admin/gallery", { waitUntil: "domcontentloaded" });
        await expect(userPage).toHaveURL(/\/403/, { timeout: 15_000 });
      } finally {
        await userCtx.close();
      }

      // 2. MODERATOR creates a draft album, assigns & reorders photos, then publishes it
      const { ctx: modCtx, page: modPage } = await loginPage(
        browser,
        mod.email,
        mod.password,
      );
      const albumTitleEn = `T4 Album ${now}`;
      const albumTitleAr = `ألبوم إحياء ${now}`;
      let createdSlug = "";
      try {
        await modPage.goto("/admin/gallery", { waitUntil: "domcontentloaded" });
        await modPage.locator('[data-testid="admin-gallery-tab-albums"]').click();
        await modPage.locator('[data-testid="admin-album-create-btn"]').click();

        await modPage.fill('[data-testid="album-name-ar-input"]', albumTitleAr);
        await modPage.fill('[data-testid="album-name-en-input"]', albumTitleEn);
        await modPage.click('[data-testid="album-save-btn"]');
        await expect(
          modPage.locator('[data-testid="album-form-modal"]'),
        ).toBeHidden({ timeout: 15_000 });

        const createdRow = await prisma.album.findFirst({
          where: { nameEn: albumTitleEn },
          select: { id: true, slug: true, published: true },
        });
        expect(createdRow).toBeTruthy();
        expect(createdRow!.published).toBe(false);
        createdAlbumIds.push(createdRow!.id);
        createdSlug = createdRow!.slug;

        await expect(
          modPage.locator(`[data-testid="admin-album-card-${createdSlug}"]`),
        ).toBeVisible({ timeout: 15_000 });

        // Draft album is hidden from /api/v1/gallery/albums and /gallery?view=albums for public
        const publicDraftRes = await request.get("/api/v1/gallery/albums");
        expect(publicDraftRes.status()).toBe(200);
        const publicDraftBody = await publicDraftRes.json();
        expect(
          publicDraftBody.albums.some((a: { slug: string }) => a.slug === createdSlug),
        ).toBe(false);

        const publicDraftDetailRes = await request.get(
          `/api/v1/gallery/albums/${createdSlug}`,
        );
        expect(publicDraftDetailRes.status()).toBe(404);

        // Manage photos in picker: search, select 2 photos, reorder, set cover, save
        await modPage.locator(`[data-testid="admin-album-photos-${createdSlug}"]`).click();
        await modPage.fill('[data-testid="album-picker-search"]', marker);
        await modPage.locator(`[data-testid="album-picker-option-${photoA.id}"]`).click();
        await modPage.locator(`[data-testid="album-picker-option-${photoB.id}"]`).click();
        await expect(modPage.locator('[data-testid="album-picker-selected-count"]')).toContainText("2");
        await modPage.locator(`[data-testid="album-picker-move-up-${photoB.id}"]`).click();
        await modPage.locator(`[data-testid="album-picker-set-cover-${photoB.id}"]`).click();
        await modPage.locator('[data-testid="album-picker-save-btn"]').click();
        await expect(modPage.locator('[data-testid="album-picker-save-btn"]')).toBeHidden({
          timeout: 15_000,
        });

        // Publish album
        await modPage.locator(`[data-testid="admin-album-toggle-publish-${createdSlug}"]`).click();
        await expect
          .poll(async () => {
            const row = await prisma.album.findUnique({
              where: { id: createdRow!.id },
              select: { published: true },
            });
            return row?.published ?? false;
          })
          .toBe(true);
      } finally {
        await modCtx.close();
      }

      // 3. Public visitor checks /gallery Photos view (date headers, PhotoZoom prev/next & arrow key) and Albums view at 360px
      const pubCtx = await browser.newContext({ viewport: { width: 360, height: 800 } });
      await pubCtx.addInitScript(() => {
        localStorage.setItem("ihyaa-locale", "en");
        localStorage.setItem("ihyaa-theme", "light");
        document.cookie = "ihyaa-locale=en; path=/";
        document.cookie = "ihyaa-theme=light; path=/";
      });
      const pubPage = await pubCtx.newPage();
      try {
        await pubPage.goto("/gallery", { waitUntil: "domcontentloaded" });
        await expect(pubPage.locator('[data-testid="phone-gallery-root"]')).toBeVisible({
          timeout: 15_000,
        });
        await expect(pubPage.getByText("Today").first()).toBeVisible();
        await expect(pubPage.getByText("Yesterday").first()).toBeVisible();
        expect(
          await pubPage.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        ).toBe(true);

        // Open newest photo in PhotoZoom and navigate next via button and ArrowRight
        await pubPage
          .locator(`[data-testid="gallery-photo-tile-${photoA.id}"]`)
          .click();
        const dialog = pubPage.getByRole("dialog");
        await expect(dialog).toBeVisible();
        await expect(dialog.locator('[data-testid="photo-zoom-counter"]')).toContainText("1 /");
        await dialog.locator('[data-testid="photo-zoom-next"]').click();
        await expect(dialog.locator('[data-testid="photo-zoom-counter"]')).toContainText("2 /");
        await pubPage.keyboard.press("ArrowLeft");
        await expect(dialog.locator('[data-testid="photo-zoom-counter"]')).toContainText("1 /");
        await pubPage.keyboard.press("Escape");
        await expect(dialog).toBeHidden();

        // Switch to Albums tab -> see published album -> open /gallery/albums/[slug]
        await pubPage.locator('[data-testid="gallery-tab-albums"]').click();
        await expect(pubPage).toHaveURL(/\/gallery\?view=albums/);
        const albumCard = pubPage.locator(`[data-testid="album-card-${createdSlug}"]`);
        await expect(albumCard).toBeVisible({ timeout: 15_000 });
        await albumCard.click();

        await pubPage.waitForURL(new RegExp(`/gallery/albums/${createdSlug}$`), {
          timeout: 15_000,
        });
        const albumCards = pubPage.locator('[data-testid="phone-gallery-root"] [data-gallery-card]');
        await expect(albumCards).toHaveCount(2, { timeout: 15_000 });
        // PhotoB was moved up to first position
        await expect(albumCards.nth(0)).toHaveAttribute("aria-label", `${marker} Yesterday`);
        await expect(albumCards.nth(1)).toHaveAttribute("aria-label", `${marker} Newest`);

        // Public v1 API checks
        const apiPhotosRes = await request.get("/api/v1/gallery/photos?limit=5");
        expect(apiPhotosRes.status()).toBe(200);
        const apiPhotosJson = await apiPhotosRes.json();
        expect(Array.isArray(apiPhotosJson.photos)).toBe(true);
        expect(apiPhotosJson.photos.length).toBeGreaterThanOrEqual(2);

        const badCursorRes = await request.get("/api/v1/gallery/photos?cursor=invalid!");
        expect(badCursorRes.status()).toBe(400);

        const apiAlbumRes = await request.get(`/api/v1/gallery/albums/${createdSlug}`);
        expect(apiAlbumRes.status()).toBe(200);
        const apiAlbumJson = await apiAlbumRes.json();
        expect(apiAlbumJson.album.slug).toBe(createdSlug);
        expect(apiAlbumJson.photos.map((p: { id: string }) => p.id)).toEqual([
          photoB.id,
          photoA.id,
        ]);
      } finally {
        await pubCtx.close();
      }
    } finally {
      if (createdAlbumIds.length > 0) {
        await prisma.album.deleteMany({ where: { id: { in: createdAlbumIds } } });
      }
      await prisma.galleryPhoto.deleteMany({ where: { id: { in: [photoA.id, photoB.id] } } });
      if (createdUserIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { actorId: { in: createdUserIds } } });
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
      await prisma.$disconnect();
    }
  });
});
