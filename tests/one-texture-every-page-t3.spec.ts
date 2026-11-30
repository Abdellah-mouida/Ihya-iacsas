import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";
import bcrypt from "bcryptjs";

import { TERMS_VERSION } from "../src/lib/terms";
import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("One texture everywhere T3");
const prisma = new PrismaClient();

async function getTextureMetrics(page: Page) {
  return page.evaluate(() => {
    const atmosphere = document.querySelectorAll('[data-testid="site-atmosphere"]');
    const patternSvg = document.querySelectorAll('[data-testid="site-atmosphere-pattern"]');
    const legacy = document.querySelectorAll('[data-testid="page-texture-layer"], .pattern-islamic');
    const svgEl = patternSvg[0] as SVGSVGElement | undefined;
    const cs = svgEl ? getComputedStyle(svgEl) : null;
    const khatam = document.querySelector("#site-khatam-pattern");

    // Verify the top-level page wrapper inside RootLayout's z-10 container does not paint an opaque background over SiteAtmosphere
    const rootChildren = Array.from(document.querySelectorAll<HTMLElement>("body > div.relative.z-10 > *"));
    const opaqueFullscreenWrappers = rootChildren.filter((el) => {
      const r = el.getBoundingClientRect();
      const bg = getComputedStyle(el).backgroundColor;
      return (
        r.height >= window.innerHeight * 0.7 &&
        bg !== "rgba(0, 0, 0, 0)" &&
        bg !== "transparent"
      );
    }).length;

    return {
      atmosphereCount: atmosphere.length,
      patternCount: patternSvg.length,
      legacyCount: legacy.length,
      hasKhatam: Boolean(khatam),
      color: cs?.color ?? "",
      opacity: cs?.opacity ?? "",
      opaqueFullscreenWrappers,
    };
  });
}

async function loginViaForm(page: Page, email: string, password: string) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.fill('[data-testid="login-email-input"]', email);
  await page.fill('[data-testid="login-password-input"]', password);
  await page.click('[data-testid="login-submit-btn"]');
  await page.waitForURL((u) => !u.pathname.includes("/login"), { timeout: 20_000 });
}

test.describe("19-T3: One global texture across every route and theme", () => {
  test.describe.configure({ timeout: 240_000 });

  test("all public, auth, member, booking, gallery, chat, error, and admin routes render the exact same single SiteAtmosphere texture as home", async ({
    browser,
  }) => {
    const suffix = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const adminPassword = crypto.randomBytes(18).toString("base64url") + String.fromCharCode(65, 97, 49, 33);
    const onboardPassword = crypto.randomBytes(18).toString("base64url") + String.fromCharCode(65, 97, 49, 33);

    const [adminUser, onboardingUser, album] = await Promise.all([
      prisma.user.create({
        data: {
          email: `t3-admin-${suffix}@example.test`,
          name: `T3 Admin ${suffix.slice(-4)}`,
          passwordHash: await bcrypt.hash(adminPassword, 6),
          role: "ADMIN",
          emailVerified: new Date(),
          onboardingCompletedAt: new Date(),
          termsAcceptedAt: new Date(),
          termsVersion: TERMS_VERSION,
          sessionVersion: 1,
          city: "Rabat",
          age: 25,
          locale: "en",
          theme: "light",
        },
        select: { id: true, email: true },
      }),
      prisma.user.create({
        data: {
          email: `t3-onboard-${suffix}@example.test`,
          name: `T3 Onboard ${suffix.slice(-4)}`,
          passwordHash: await bcrypt.hash(onboardPassword, 6),
          role: "USER",
          emailVerified: new Date(),
          onboardingCompletedAt: null,
          sessionVersion: 1,
          locale: "en",
          theme: "light",
        },
        select: { id: true, email: true },
      }),
      prisma.album.create({
        data: {
          slug: `t3-texture-album-${suffix}`,
          nameAr: `ألبوم ${suffix}`,
          nameEn: `Texture Album ${suffix}`,
          published: true,
        },
        select: { id: true, slug: true },
      }),
    ]);

    try {
      // 1. Check all 4 themes on key routes (/, /gallery, /login)
      for (const theme of ["light", "sunset", "amoled", "black"] as const) {
        const themeCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        await themeCtx.addInitScript((th) => {
          localStorage.setItem("ihyaa-locale", "en");
          localStorage.setItem("ihyaa-theme", th);
          document.cookie = "ihyaa-locale=en; path=/";
          document.cookie = `ihyaa-theme=${th}; path=/`;
        }, theme);
        const page = await themeCtx.newPage();
        try {
          await page.goto("/", { waitUntil: "domcontentloaded" });
          const homeMetrics = await getTextureMetrics(page);
          expect(homeMetrics.atmosphereCount).toBe(1);
          expect(homeMetrics.patternCount).toBe(1);
          expect(homeMetrics.legacyCount).toBe(0);
          expect(homeMetrics.hasKhatam).toBe(true);
          expect(homeMetrics.opaqueFullscreenWrappers).toBe(0);

          for (const route of ["/gallery", `/gallery/albums/${album.slug}`, "/login"]) {
            await page.goto(route, { waitUntil: "domcontentloaded" });
            const metrics = await getTextureMetrics(page);
            expect(metrics, `route ${route} in theme ${theme}`).toEqual(homeMetrics);
          }
        } finally {
          await themeCtx.close();
        }
      }

      // 2. Onboarding route with incomplete user
      const onboardCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await onboardCtx.addInitScript(() => {
        localStorage.setItem("ihyaa-locale", "en");
        localStorage.setItem("ihyaa-theme", "light");
        document.cookie = "ihyaa-locale=en; path=/";
        document.cookie = "ihyaa-theme=light; path=/";
      });
      const onboardPage = await onboardCtx.newPage();
      try {
        await onboardPage.goto("/", { waitUntil: "domcontentloaded" });
        const baseline = await getTextureMetrics(onboardPage);
        await loginViaForm(onboardPage, onboardingUser.email!, onboardPassword);
        await onboardPage.goto("/onboarding", { waitUntil: "domcontentloaded" });
        expect(await getTextureMetrics(onboardPage)).toEqual(baseline);
      } finally {
        await onboardCtx.close();
      }

      // 3. Full route sweep (public, auth, error/403/404, member, booking, chat/messages, notifications, admin)
      const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await adminCtx.addInitScript(() => {
        localStorage.setItem("ihyaa-locale", "en");
        localStorage.setItem("ihyaa-theme", "light");
        document.cookie = "ihyaa-locale=en; path=/";
        document.cookie = "ihyaa-theme=light; path=/";
      });
      const adminPage = await adminCtx.newPage();
      try {
        await adminPage.goto("/", { waitUntil: "domcontentloaded" });
        const homeBaseline = await getTextureMetrics(adminPage);

        const publicAndErrorRoutes = [
          "/events",
          "/gallery",
          "/gallery?view=albums",
          `/gallery/albums/${album.slug}`,
          "/terms",
          "/privacy",
          "/login",
          "/signup",
          "/forgot-password",
          "/verify-email",
          "/403",
          "/this-route-should-404-t3",
        ];

        for (const route of publicAndErrorRoutes) {
          await adminPage.goto(route, { waitUntil: "domcontentloaded" });
          const m = await getTextureMetrics(adminPage);
          expect(m, `public/error route ${route}`).toEqual(homeBaseline);
        }

        await loginViaForm(adminPage, adminUser.email!, adminPassword);

        const memberAndAdminRoutes = [
          "/profile",
          "/settings",
          `/u/${adminUser.id}`,
          "/notifications",
          "/chat",
          "/messages",
          "/book",
          "/events/majlis-ihyaa/book",
          "/change-password",
          "/admin",
          "/admin/gallery",
          "/admin/events",
          "/admin/users",
          "/admin/bookings",
          "/admin/branches",
          "/admin/carousel",
          "/admin/contacts",
          "/admin/moderation",
          "/admin/logs",
        ];

        for (const route of memberAndAdminRoutes) {
          await adminPage.goto(route, { waitUntil: "domcontentloaded" });
          const m = await getTextureMetrics(adminPage);
          expect(m, `member/admin route ${route}`).toEqual(homeBaseline);
        }
      } finally {
        await adminCtx.close();
      }
    } finally {
      await prisma.album.deleteMany({ where: { id: album.id } });
      await prisma.user.deleteMany({ where: { id: { in: [adminUser.id, onboardingUser.id] } } });
      await prisma.$disconnect();
    }
  });
});
