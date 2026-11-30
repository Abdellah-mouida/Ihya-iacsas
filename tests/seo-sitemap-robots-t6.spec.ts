import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";

import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("SEO sitemap, robots & metadata T6");
const prisma = new PrismaClient();

const PRIVATE_PATHS = [
  "/admin",
  "/login",
  "/signup",
  "/profile",
  "/settings",
  "/chat",
  "/messages",
  "/notifications",
  "/onboarding",
  "/book",
  "/u/",
  "/api/",
  "/forgot-password",
  "/verify-email",
  "/change-password",
  "/403",
];

test.describe("19-T6: Whole-site SEO, sitemap, robots, metadata, JSON-LD, and headings", () => {
  test.describe.configure({ timeout: 120_000 });

  test("sitemap & robots exclude private routes and draft albums, public pages have canonical/OG/JSON-LD/single h1, and 404 returns real 404", async ({
    browser,
    request,
  }) => {
    const suffix = `${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    const pubSlug = `t6-pub-${suffix}`;
    const draftSlug = `t6-draft-${suffix}`;

    const [pubAlbum, draftAlbum] = await Promise.all([
      prisma.album.create({
        data: {
          slug: pubSlug,
          nameAr: `ألبوم عام ${suffix}`,
          nameEn: `Public Album ${suffix}`,
          published: true,
        },
        select: { id: true, slug: true },
      }),
      prisma.album.create({
        data: {
          slug: draftSlug,
          nameAr: `ألبوم مسودة ${suffix}`,
          nameEn: `Draft Album ${suffix}`,
          published: false,
        },
        select: { id: true, slug: true },
      }),
    ]);

    try {
      // 1. Sitemap check
      const sitemapRes = await request.get("/sitemap.xml");
      expect(sitemapRes.status()).toBe(200);
      const sitemapXml = await sitemapRes.text();
      expect(sitemapXml).toContain("/events");
      expect(sitemapXml).toContain("/gallery");
      expect(sitemapXml).toContain("/terms");
      expect(sitemapXml).toContain("/privacy");
      expect(sitemapXml).toContain(`/gallery/albums/${pubSlug}`);
      expect(sitemapXml).not.toContain(draftSlug);
      for (const priv of PRIVATE_PATHS) {
        expect(sitemapXml, `sitemap must not contain ${priv}`).not.toContain(priv);
      }

      // 2. Robots.txt check
      const robotsRes = await request.get("/robots.txt");
      expect(robotsRes.status()).toBe(200);
      const robotsTxt = await robotsRes.text();
      expect(robotsTxt).toContain("Disallow: /admin");
      expect(robotsTxt).toContain("Disallow: /api");
      expect(robotsTxt).toContain("Disallow: /profile");
      expect(robotsTxt).toContain("Disallow: /chat");
      expect(robotsTxt).toContain("Disallow: /messages");
      expect(robotsTxt).toContain("Sitemap:");
      expect(robotsTxt).toContain("/sitemap.xml");

      // 3. Real 404 status code (no soft 404)
      const notFoundRes = await request.get(`/this-page-does-not-exist-t6-${suffix}`);
      expect(notFoundRes.status()).toBe(404);
      const missingAlbumRes = await request.get(`/gallery/albums/${draftSlug}`);
      expect(missingAlbumRes.status()).toBe(404);

      // 4. Default & Album OpenGraph images return 200 image/png
      const ogHomeRes = await request.get("/opengraph-image");
      expect(ogHomeRes.status()).toBe(200);
      expect(ogHomeRes.headers()["content-type"]).toContain("image/png");

      // 5. Public pages DOM, headings, metadata, JSON-LD, cookie locale SSR
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const origin = new URL(test.info().project.use.baseURL ?? "http://localhost:3000").origin;
      await ctx.addCookies([{ name: "ihyaa-locale", value: "en", url: origin }]);
      await ctx.addInitScript(() => {
        localStorage.setItem("ihyaa-locale", "en");
      });
      const page = await ctx.newPage();
      try {
        for (const path of ["/", "/events", "/gallery", `/gallery/albums/${pubSlug}`, "/terms", "/privacy"]) {
          await page.goto(path, { waitUntil: "domcontentloaded" });
          const seo = await page.evaluate(() => {
            const html = document.documentElement;
            const h1s = Array.from(document.querySelectorAll("h1"));
            const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href");
            const desc = document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "";
            const ogLocale = document.querySelector('meta[property="og:locale"]')?.getAttribute("content");
            const ldScripts = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((s) =>
              JSON.parse(s.textContent || "{}"),
            );
            return {
              lang: html.lang,
              dir: html.dir,
              title: document.title,
              descLength: desc.length,
              canonical,
              ogLocale,
              h1Count: h1s.length,
              h1Text:
                h1s[0]?.querySelector(".fold-text-sr-only")?.textContent?.trim() ??
                h1s[0]?.textContent?.trim() ??
                "",
              ldCount: ldScripts.length,
              ldRaw: JSON.stringify(ldScripts),
            };
          });
          expect(seo.lang, path).toBe("en");
          expect(seo.dir, path).toBe("ltr");
          expect(seo.h1Count, `${path} h1 count`).toBe(1);
          expect(seo.h1Text.length, `${path} h1 text`).toBeGreaterThan(3);
          expect(seo.canonical, `${path} canonical`).toBeTruthy();
          expect(seo.ogLocale, `${path} og:locale`).toBe("en_US");
          expect(seo.descLength, `${path} description len`).toBeGreaterThanOrEqual(115);
          expect(seo.descLength, `${path} description len`).toBeLessThanOrEqual(165);
          expect(seo.ldCount, `${path} JSON-LD`).toBeGreaterThan(0);
          if (path === "/") {
            expect(seo.ldRaw).toContain("Organization");
            expect(seo.ldRaw).toContain("https://www.instagram.com/i7yae_shabab");
            expect(seo.h1Text).toContain("And is one who was dead");
          }
          if (path === "/gallery") {
            expect(seo.ldRaw).toContain("ImageGallery");
          }
        }

        // Auth entry pages: noindex, follow
        for (const authPath of ["/login", "/signup"]) {
          await page.goto(authPath, { waitUntil: "domcontentloaded" });
          const robotsMeta = await page
            .locator('meta[name="robots"]')
            .getAttribute("content");
          expect(robotsMeta ?? "", authPath).toContain("noindex");
          expect(robotsMeta ?? "", authPath).toContain("follow");
        }
      } finally {
        await ctx.close();
      }
    } finally {
      await prisma.album.deleteMany({ where: { id: { in: [pubAlbum.id, draftAlbum.id] } } });
      await prisma.$disconnect();
    }
  });
});
