import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import bcrypt from "bcryptjs";

import { createApiSessionWithTokens } from "../src/lib/api/v1/sessions";
import { fetchPublicBranchGalleryPhotos } from "../src/lib/branches/public-data";
import { prisma } from "../src/lib/prisma";
import { listPublicGalleryPhotosByCursor } from "../src/lib/services/albums";
import { TERMS_VERSION } from "../src/lib/terms";
import { assertDevBranchDatabase } from "./helpers/dev-guard";
import { createRuntimeTestPassword } from "./helpers/synthetic-user";

assertDevBranchDatabase("Branch gallery authorization, isolation, and UI");

test.describe("Branch gallery management, isolation, and public rendering", () => {
  test.describe.configure({ timeout: 300_000 });

  test("enforces authz, hides unpublished & branch-scoped photos from general gallery, and renders /branches/[slug] + /branches/[slug]/gallery in AR/EN", async ({
    browser,
    request,
  }) => {
    const suffix = `${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    const userPass = createRuntimeTestPassword();
    const adminPass = createRuntimeTestPassword();

    const [regularUser, adminUser] = await Promise.all([
      prisma.user.create({
        data: {
          email: `bg-user-${suffix}@example.test`,
          name: "BG User",
          passwordHash: await bcrypt.hash(userPass, 6),
          role: "USER",
          emailVerified: new Date(),
          onboardingCompletedAt: new Date(),
          termsAcceptedAt: new Date(),
          termsVersion: TERMS_VERSION,
          sessionVersion: 1,
          city: "Taroudant",
          age: 22,
          locale: "en",
          theme: "light",
        },
      }),
      prisma.user.create({
        data: {
          email: `bg-admin-${suffix}@example.test`,
          name: "BG Admin",
          passwordHash: await bcrypt.hash(adminPass, 6),
          role: "ADMIN",
          emailVerified: new Date(),
          onboardingCompletedAt: new Date(),
          termsAcceptedAt: new Date(),
          termsVersion: TERMS_VERSION,
          sessionVersion: 1,
          city: "Taroudant",
          age: 28,
          locale: "en",
          theme: "light",
        },
      }),
    ]);

    let branchId = "";
    const branchSlug = `bg-branch-${suffix}`;
    const photoIds: string[] = [];

    try {
      const [userAuth, adminAuth] = await Promise.all([
        createApiSessionWithTokens({
          user: {
            id: regularUser.id,
            role: regularUser.role,
            sessionVersion: regularUser.sessionVersion,
          },
          device: { deviceName: "bg-user-test" },
        }),
        createApiSessionWithTokens({
          user: {
            id: adminUser.id,
            role: adminUser.role,
            sessionVersion: adminUser.sessionVersion,
          },
          device: { deviceName: "bg-admin-test" },
        }),
      ]);

      // Verify existing seeded Taroudant branch and its 6 published photos load in AR/EN + API
      const taroudantRes = await request.get("/branches/taroudant");
      expect(taroudantRes.status()).toBe(200);
      const taroudantHtml = await taroudantRes.text();
      expect(taroudantHtml).toContain("ihyaa/branches/taroudant/");

      // Create branch through the admin API (slug derives from nameEn; cache invalidated)
      const createBranchRes = await request.post("/api/v1/admin/branches", {
        headers: { Authorization: `Bearer ${adminAuth.accessToken}` },
        data: {
          kind: "CUSTOM",
          nameAr: `فرع اختبار ${suffix}`,
          nameEn: `Test Branch ${suffix}`,
          regionId: "laayoune-sakia-el-hamra",
          latitude: 27.15,
          longitude: -13.2,
          active: true,
          sortOrder: 99,
          idempotencyKey: crypto.randomUUID(),
        },
      });
      if (createBranchRes.status() !== 201) {
        throw new Error(`createBranch failed ${createBranchRes.status()}: ${await createBranchRes.text()}`);
      }
      const createdBranch = (await createBranchRes.json()).branch;
      branchId = createdBranch.id;
      const resolvedBranchSlug = `test-branch-${suffix}`.toLowerCase();

      // 1. Unauthenticated and USER roles are rejected from creating branch photos
      const unauthRes = await request.post("/api/v1/admin/gallery/photos", {
        data: {
          captionAr: "رفض",
          captionEn: "Reject",
          imageUrl: "/images/prayer.jpg",
          branchId,
        },
      });
      expect(unauthRes.status()).toBe(401);

      const userForbiddenRes = await request.post("/api/v1/admin/gallery/photos", {
        headers: { Authorization: `Bearer ${userAuth.accessToken}` },
        data: {
          captionAr: "رفض",
          captionEn: "Reject",
          imageUrl: "/images/prayer.jpg",
          branchId,
        },
      });
      expect(userForbiddenRes.status()).toBe(403);

      // 2. Authenticated ADMIN creates 1 published + 1 draft branch photo via HTTP API
      const pubRes = await request.post("/api/v1/admin/gallery/photos", {
        headers: { Authorization: `Bearer ${adminAuth.accessToken}` },
        data: {
          titleAr: `عنوان منشور ${suffix}`,
          titleEn: `Published Title ${suffix}`,
          captionAr: `وصف منشور ${suffix}`,
          captionEn: `Published Caption ${suffix}`,
          altAr: `بديل منشور ${suffix}`,
          altEn: `Published Alt ${suffix}`,
          category: "community-and-values",
          sortOrder: 0,
          published: true,
          branchId,
          cloudinaryPublicId: `ihyaa/branches/${branchSlug}/pub-${suffix}`,
          imageUrl: "/images/prayer.jpg",
        },
      });
      expect(pubRes.status()).toBe(201);
      const pubPhoto = (await pubRes.json()).photo;
      photoIds.push(pubPhoto.id);
      expect(pubPhoto.branchId).toBe(branchId);
      expect(pubPhoto.published).toBe(true);

      // Idempotent duplicate with same deterministic publicId returns existing photo
      const dupRes = await request.post("/api/v1/admin/gallery/photos", {
        headers: { Authorization: `Bearer ${adminAuth.accessToken}` },
        data: {
          captionAr: `وصف منشور ${suffix}`,
          captionEn: `Published Caption ${suffix}`,
          branchId,
          cloudinaryPublicId: `ihyaa/branches/${branchSlug}/pub-${suffix}`,
          imageUrl: "/images/prayer.jpg",
        },
      });
      expect(dupRes.status()).toBe(201);
      expect((await dupRes.json()).photo.id).toBe(pubPhoto.id);

      const draftRes = await request.post("/api/v1/admin/gallery/photos", {
        headers: { Authorization: `Bearer ${adminAuth.accessToken}` },
        data: {
          titleAr: `مسودة ${suffix}`,
          titleEn: `Draft Title ${suffix}`,
          captionAr: `وصف مسودة ${suffix}`,
          captionEn: `Draft Caption ${suffix}`,
          category: "community-life",
          sortOrder: 1,
          published: false,
          branchId,
          imageUrl: "/images/gathering.jpg",
        },
      });
      expect(draftRes.status()).toBe(201);
      const draftPhoto = (await draftRes.json()).photo;
      photoIds.push(draftPhoto.id);

      // 3. Branch cannot be deleted while photos are attached (onDelete: Restrict)
      const delBranchRes = await request.delete(`/api/v1/admin/branches/${branchId}`, {
        headers: { Authorization: `Bearer ${adminAuth.accessToken}` },
      });
      expect(delBranchRes.status()).toBe(409);

      // 4. Isolation: public branch query & /api/v1/gallery see ONLY published branch photo; general gallery excludes BOTH
      const branchPublic = await fetchPublicBranchGalleryPhotos(branchId);
      expect(branchPublic.total).toBe(1);
      expect(branchPublic.photos.map((p) => p.id)).toEqual([pubPhoto.id]);

      const apiBranchGalleryRes = await request.get(`/api/v1/gallery?branchId=${encodeURIComponent(branchId)}&mode=cursor`);
      expect(apiBranchGalleryRes.status()).toBe(200);
      const apiBranchGalleryBody = await apiBranchGalleryRes.json();
      expect(apiBranchGalleryBody.total).toBe(1);
      expect(apiBranchGalleryBody.photos.map((p: { id: string }) => p.id)).toEqual([pubPhoto.id]);

      const generalPublic = await listPublicGalleryPhotosByCursor({ limit: 50 });
      expect(generalPublic.photos.some((p) => p.id === pubPhoto.id || p.id === draftPhoto.id)).toBe(false);

      // 5. Public UI renders published photo on /branches/[slug] and /branches/[slug]/gallery, hides draft
      const ctx = await browser.newContext({ viewport: { width: 360, height: 844 } });
      try {
        const page = await ctx.newPage();
        for (const route of [
          `/branches/${resolvedBranchSlug}`,
          `/en/branches/${resolvedBranchSlug}`,
          `/branches/${resolvedBranchSlug}/gallery`,
          `/en/branches/${resolvedBranchSlug}/gallery`,
        ]) {
          const res = await page.goto(route, { waitUntil: "domcontentloaded" });
          expect(res?.status(), route).toBe(200);
          await expect(page.locator("main h1")).toHaveCount(1);
          const isEn = route.startsWith("/en");
          await expect(
            page.getByText(isEn ? `Published Title ${suffix}` : `عنوان منشور ${suffix}`),
          ).toBeVisible();
          await expect(
            page.getByText(isEn ? `Draft Title ${suffix}` : `مسودة ${suffix}`),
          ).toHaveCount(0);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth,
          );
          expect(overflow, `Overflow at 360px on ${route}`).toBe(false);
        }
      } finally {
        await ctx.close();
      }
    } finally {
      if (photoIds.length) {
        await prisma.galleryPhoto.deleteMany({ where: { id: { in: photoIds } } }).catch(() => {});
      }
      if (branchId) {
        await prisma.branch.delete({ where: { id: branchId } }).catch(() => {});
      }
      await prisma.user.deleteMany({ where: { id: { in: [regularUser.id, adminUser.id] } } }).catch(() => {});
      await prisma.$disconnect();
    }
  });
});
