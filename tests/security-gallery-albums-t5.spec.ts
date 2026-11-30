import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import bcrypt from "bcryptjs";

import { createApiSessionWithTokens } from "../src/lib/api/v1/sessions";
import { ForbiddenError } from "../src/lib/permissions";
import { createAlbumForActor, listAlbums, getAlbumBySlug } from "../src/lib/services/albums";
import { TERMS_VERSION } from "../src/lib/terms";
import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("Security gallery/albums T5");
const prisma = new PrismaClient();

test.describe("19-T5: Gallery & albums draft visibility, mustChangePassword, and authorization", () => {
  test.describe.configure({ timeout: 120_000 });

  test("draft albums are hidden from unauthenticated, USER, and mustChangePassword sessions while MODERATOR sees them", async ({
    browser,
    request,
  }) => {
    const suffix = `${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    const modPassword = crypto.randomBytes(18).toString("base64url") + String.fromCharCode(65, 97, 49, 33);
    const tempPassword = crypto.randomBytes(18).toString("base64url") + String.fromCharCode(65, 97, 49, 33);
    const userPassword = crypto.randomBytes(18).toString("base64url") + String.fromCharCode(65, 97, 49, 33);

    const [modUser, tempAdmin, regularUser] = await Promise.all([
      prisma.user.create({
        data: {
          email: `t5-mod-${suffix}@example.test`,
          name: "T5 Mod",
          passwordHash: await bcrypt.hash(modPassword, 6),
          role: "MODERATOR",
          emailVerified: new Date(),
          onboardingCompletedAt: new Date(),
          termsAcceptedAt: new Date(),
          termsVersion: TERMS_VERSION,
          sessionVersion: 1,
          city: "Rabat",
          age: 24,
        },
        select: { id: true, email: true, role: true },
      }),
      prisma.user.create({
        data: {
          email: `t5-temp-admin-${suffix}@example.test`,
          name: "T5 Temp Admin",
          passwordHash: await bcrypt.hash(tempPassword, 6),
          mustChangePassword: true,
          role: "ADMIN",
          emailVerified: new Date(),
          onboardingCompletedAt: new Date(),
          termsAcceptedAt: new Date(),
          termsVersion: TERMS_VERSION,
          sessionVersion: 1,
          city: "Rabat",
          age: 24,
        },
        select: { id: true, email: true, role: true },
      }),
      prisma.user.create({
        data: {
          email: `t5-user-${suffix}@example.test`,
          name: "T5 User",
          passwordHash: await bcrypt.hash(userPassword, 6),
          role: "USER",
          emailVerified: new Date(),
          onboardingCompletedAt: new Date(),
          termsAcceptedAt: new Date(),
          termsVersion: TERMS_VERSION,
          sessionVersion: 1,
          city: "Rabat",
          age: 24,
        },
        select: { id: true, email: true, role: true },
      }),
    ]);

    const draftSlug = `t5-draft-${suffix}`;
    const draftAlbum = await prisma.album.create({
      data: {
        slug: draftSlug,
        nameAr: `مسودة ${suffix}`,
        nameEn: `Draft ${suffix}`,
        published: false,
        sortOrder: 0,
      },
      select: { id: true, slug: true },
    });

    try {
      // Service-level authz checks
      await expect(
        createAlbumForActor({ id: regularUser.id, role: "USER" }, { nameAr: "Unauthorized" }),
      ).rejects.toThrow(ForbiddenError);

      const modAlbums = await listAlbums({ actor: { id: modUser.id, role: "MODERATOR" }, includeDrafts: true });
      expect(modAlbums.albums.some((a) => a.slug === draftSlug)).toBe(true);

      const anonAlbums = await listAlbums({ actor: null, includeDrafts: true });
      expect(anonAlbums.albums.some((a) => a.slug === draftSlug)).toBe(false);
      expect(await getAlbumBySlug({ slug: draftSlug, actor: null, includeDrafts: true })).toBeNull();

      // API v1 draft leakage & mustChangePassword checks
      const anonApi = await request.get(`/api/v1/gallery/albums/${draftSlug}?includeDrafts=true`);
      expect(anonApi.status()).toBe(404);

      const tempSession = await createApiSessionWithTokens({
        user: {
          id: tempAdmin.id,
          role: "ADMIN",
          sessionVersion: 1,
          mustChangePassword: true,
        },
      });
      const tempApi = await request.get(`/api/v1/gallery/albums/${draftSlug}?includeDrafts=true`, {
        headers: { Authorization: `Bearer ${tempSession.accessToken}` },
      });
      expect(tempApi.status()).toBe(403);

      // Web page checks: MODERATOR sees draft on /gallery?view=albums and /gallery/albums/[slug]
      const modCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await modCtx.addInitScript(() => {
        localStorage.setItem("ihyaa-locale", "en");
        document.cookie = "ihyaa-locale=en; path=/";
      });
      const modPage = await modCtx.newPage();
      try {
        await modPage.goto("/login", { waitUntil: "domcontentloaded" });
        await modPage.fill('[data-testid="login-email-input"]', modUser.email!);
        await modPage.fill('[data-testid="login-password-input"]', modPassword);
        await modPage.click('[data-testid="login-submit-btn"]');
        await modPage.waitForURL((u) => !u.pathname.includes("/login"), { timeout: 20_000 });

        await modPage.goto("/gallery?view=albums", { waitUntil: "domcontentloaded" });
        await expect(modPage.locator(`[data-testid="album-card-${draftSlug}"]`)).toBeVisible({
          timeout: 15_000,
        });
        await modPage.goto(`/gallery/albums/${draftSlug}`, { waitUntil: "domcontentloaded" });
        await expect(modPage.locator("main h1")).toContainText(`Draft ${suffix}`);
      } finally {
        await modCtx.close();
      }
    } finally {
      await prisma.apiSession.deleteMany({ where: { userId: tempAdmin.id } });
      await prisma.album.deleteMany({ where: { id: draftAlbum.id } });
      await prisma.user.deleteMany({
        where: { id: { in: [modUser.id, tempAdmin.id, regularUser.id] } },
      });
      await prisma.$disconnect();
    }
  });
});
