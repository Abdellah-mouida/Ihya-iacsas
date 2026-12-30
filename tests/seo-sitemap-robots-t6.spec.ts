import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";

import { filterIndexNowUrls, isAllowlistedPublicPath } from "../src/lib/indexnow";
import { CANONICAL_SITE_URL, getSiteUrl } from "../src/lib/seo";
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
      expect(sitemapXml).toContain("https://ihyaa.is-cool.dev");
      expect(sitemapXml).not.toContain(".vercel.app");
      expect(sitemapXml).toContain("/about");
      expect(sitemapXml).toContain("/en/about");
      expect(sitemapXml).toContain("/activities");
      expect(sitemapXml).toContain("/en/activities");
      expect(sitemapXml).toContain("/activities/gatherings");
      expect(sitemapXml).toContain("/en/activities/gatherings");
      expect(sitemapXml).toContain("/events");
      expect(sitemapXml).toContain("/en/events");
      expect(sitemapXml).toContain("/gallery");
      expect(sitemapXml).toContain("/en/gallery");
      expect(sitemapXml).toContain("/branches");
      expect(sitemapXml).toContain("/en/branches");
      expect(sitemapXml).not.toContain("/branches/agadir");
      expect(sitemapXml).not.toContain("/branches/rabat");
      expect(sitemapXml).toContain("/contact");
      expect(sitemapXml).toContain("/en/contact");
      expect(sitemapXml).toContain("/terms");
      expect(sitemapXml).toContain("/en/terms");
      expect(sitemapXml).toContain("/privacy");
      expect(sitemapXml).toContain("/en/privacy");
      expect(sitemapXml).toContain(`/gallery/albums/${pubSlug}`);
      expect(sitemapXml).toContain(`/en/gallery/albums/${pubSlug}`);
      expect(sitemapXml).toContain('hreflang="ar"');
      expect(sitemapXml).toContain('hreflang="en"');
      expect(sitemapXml).toContain('hreflang="x-default"');
      expect(sitemapXml).not.toContain("/search");
      expect(sitemapXml).not.toContain(draftSlug);
      for (const priv of PRIVATE_PATHS) {
        expect(sitemapXml, `sitemap must not contain ${priv}`).not.toContain(priv);
      }

      // Static export XML check in docs/seo/search-console/sitemap.xml
      const exportedSitemap = fs.readFileSync(
        path.join(process.cwd(), "docs/seo/search-console/sitemap.xml"),
        "utf8",
      );
      expect(exportedSitemap).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
      expect(exportedSitemap).toContain("https://ihyaa.is-cool.dev/en/events");
      expect(exportedSitemap).not.toContain(".vercel.app");

      // 2. Robots.txt check
      const robotsRes = await request.get("/robots.txt");
      expect(robotsRes.status()).toBe(200);
      const robotsTxt = await robotsRes.text();
      expect(robotsTxt).toContain("Allow: /en");
      expect(robotsTxt).toContain("Allow: /about");
      expect(robotsTxt).toContain("Allow: /activities");
      expect(robotsTxt).toContain("Allow: /branches");
      expect(robotsTxt).toContain("Allow: /contact");
      expect(robotsTxt).toContain("Allow: /llms.txt");
      expect(robotsTxt).toContain("User-Agent: OAI-SearchBot");
      expect(robotsTxt).toContain("User-Agent: Claude-SearchBot");
      expect(robotsTxt).toContain("User-Agent: PerplexityBot");
      expect(robotsTxt).toContain("User-Agent: GPTBot");
      expect(robotsTxt).toContain("Disallow: /admin");
      expect(robotsTxt).toContain("Disallow: /api");
      expect(robotsTxt).toContain("Disallow: /search");
      expect(robotsTxt).toContain("Disallow: /profile");
      expect(robotsTxt).toContain("Disallow: /chat");
      expect(robotsTxt).toContain("Disallow: /messages");
      expect(robotsTxt).toContain("Sitemap: https://ihyaa.is-cool.dev/sitemap.xml");

      // 2a. llms.txt & llms-full.txt AI reference endpoints
      const llmsRes = await request.get("/llms.txt");
      expect(llmsRes.status()).toBe(200);
      expect(llmsRes.headers()["content-type"]).toContain("text/plain");
      const llmsText = await llmsRes.text();
      expect(llmsText).toContain("# Ihyaa (Ihyaa Youth Program / برنامج إحياء الشبابي)");
      expect(llmsText).toContain("https://ihyaa.is-cool.dev/activities/gatherings");
      expect(llmsText).not.toContain(draftSlug);

      const llmsFullRes = await request.get("/llms-full.txt");
      expect(llmsFullRes.status()).toBe(200);
      expect(llmsFullRes.headers()["content-type"]).toContain("text/plain");
      const llmsFullText = await llmsFullRes.text();
      expect(llmsFullText).toContain("Ihyaa Youth Program");
      expect(llmsFullText).toContain("https://ihyaa.is-cool.dev");
      expect(llmsFullText).not.toContain("Alternate Names & Aliases: is-cool.dev");
      expect(llmsFullText).toContain("0615789337");

      // 2b. /ar redirect check (no duplicate Arabic URLs)
      const arRedirectRes = await request.get("/ar/events", { maxRedirects: 0 });
      expect(arRedirectRes.status()).toBe(308);
      expect(arRedirectRes.headers()["location"]).toMatch(/\/events$/);

      // 2c. Cookie-free crawl: / renders Arabic RTL; /en renders English LTR with reciprocal hreflang
      const arHomeHtml = await (await request.get("/")).text();
      expect(arHomeHtml).toContain('lang="ar"');
      expect(arHomeHtml).toContain('dir="rtl"');
      expect(arHomeHtml).toContain('rel="canonical" href="https://ihyaa.is-cool.dev"');
      expect(arHomeHtml).toContain('rel="alternate" hrefLang="en" href="https://ihyaa.is-cool.dev/en"');
      expect(arHomeHtml).toContain('rel="alternate" hrefLang="x-default" href="https://ihyaa.is-cool.dev"');

      const enHomeHtml = await (await request.get("/en")).text();
      expect(enHomeHtml).toContain('lang="en"');
      expect(enHomeHtml).toContain('dir="ltr"');
      expect(enHomeHtml).toContain('rel="canonical" href="https://ihyaa.is-cool.dev/en"');
      expect(enHomeHtml).toContain('rel="alternate" hrefLang="ar" href="https://ihyaa.is-cool.dev"');
      expect(enHomeHtml).toContain('rel="alternate" hrefLang="x-default" href="https://ihyaa.is-cool.dev"');
      expect(enHomeHtml).not.toContain("noindex");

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
            expect(seo.title).toBe("Ihyaa Youth Program");
            expect(seo.ldRaw).toContain("Organization");
            expect(seo.ldRaw).toContain("https://www.instagram.com/i7yae_shabab");
            expect(seo.h1Text).toContain("Ihyaa Youth Program in Morocco");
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

  test("bilingual /en routes enforce unique titles/descriptions, reciprocal hreflang, and noindex exclusion", async ({
    browser,
  }) => {
    const publicPairs = [
      { ar: "/", en: "/en" },
      { ar: "/events", en: "/en/events" },
      { ar: "/gallery", en: "/en/gallery" },
      { ar: "/terms", en: "/en/terms" },
      { ar: "/privacy", en: "/en/privacy" },
    ];

    const seenTitles = new Set<string>();
    const seenDescs = new Set<string>();

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    // Even with stale Arabic localStorage, /en/* must render English LTR
    await ctx.addInitScript(() => {
      localStorage.setItem("ihyaa-locale", "ar");
    });
    const page = await ctx.newPage();
    try {
      for (const pair of publicPairs) {
        await page.goto(pair.en, { waitUntil: "domcontentloaded" });
        const data = await page.evaluate(() => {
          const robots =
            document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "";
          const canonical =
            document.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? "";
          const alternates = Array.from(
            document.querySelectorAll('link[rel="alternate"][hreflang]'),
          ).map((el) => ({
            hreflang: el.getAttribute("hreflang"),
            href: el.getAttribute("href"),
          }));
          const desc =
            document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "";
          const ldScripts = Array.from(
            document.querySelectorAll('script[type="application/ld+json"]'),
          ).map((s) => JSON.parse(s.textContent || "{}"));
          return {
            lang: document.documentElement.lang,
            dir: document.documentElement.dir,
            title: document.title,
            desc,
            robots,
            canonical,
            alternates,
            ldCount: ldScripts.length,
          };
        });

        expect(data.lang, pair.en).toBe("en");
        expect(data.dir, pair.en).toBe("ltr");
        expect(data.robots, pair.en).not.toContain("noindex");
        expect(data.canonical, pair.en).toBe(
          `${CANONICAL_SITE_URL}${pair.en}`,
        );
        expect(data.canonical).not.toContain(".vercel.app");
        expect(data.alternates).toEqual(
          expect.arrayContaining([
            {
              hreflang: "ar",
              href: `${CANONICAL_SITE_URL}${pair.ar === "/" ? "" : pair.ar}`,
            },
            { hreflang: "en", href: `${CANONICAL_SITE_URL}${pair.en}` },
            {
              hreflang: "x-default",
              href: `${CANONICAL_SITE_URL}${pair.ar === "/" ? "" : pair.ar}`,
            },
          ]),
        );
        expect(data.desc.length, pair.en).toBeGreaterThanOrEqual(115);
        expect(data.desc.length, pair.en).toBeLessThanOrEqual(165);
        expect(data.ldCount, pair.en).toBeGreaterThan(0);

        expect(seenTitles.has(data.title), `Duplicate title on ${pair.en}`).toBe(false);
        if (pair.en === "/en") {
          expect(data.title).toBe("Ihyaa Youth Program");
        }
        expect(seenDescs.has(data.desc), `Duplicate desc on ${pair.en}`).toBe(false);
        seenTitles.add(data.title);
        seenDescs.add(data.desc);
      }
    } finally {
      await ctx.close();
    }
  });

  test("unit: getSiteUrl ignores preview URLs and IndexNow only allows public routes", () => {
    const prevEnv = {
      VERCEL_ENV: process.env.VERCEL_ENV,
      NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    };
    try {
      process.env.VERCEL_ENV = "preview";
      process.env.NEXT_PUBLIC_SITE_URL = "https://ihya-preview-git-feat.vercel.app";
      expect(getSiteUrl()).toBe(CANONICAL_SITE_URL);

      process.env.VERCEL_ENV = "production";
      process.env.NEXT_PUBLIC_SITE_URL = "https://ihya-iacsas.vercel.app";
      process.env.NEXT_PUBLIC_APP_URL = "";
      process.env.VERCEL_PROJECT_PRODUCTION_URL = "ihyaa.is-cool.dev";
      expect(getSiteUrl()).toBe(CANONICAL_SITE_URL);

      expect(isAllowlistedPublicPath("/")).toBe(true);
      expect(isAllowlistedPublicPath("/about")).toBe(true);
      expect(isAllowlistedPublicPath("/en/activities/gatherings")).toBe(true);
      expect(isAllowlistedPublicPath("/en/events")).toBe(true);
      expect(isAllowlistedPublicPath("/events/majlis-ihyaa")).toBe(true);
      expect(isAllowlistedPublicPath("/branches/rabat")).toBe(true);
      expect(isAllowlistedPublicPath("/contact")).toBe(true);
      expect(isAllowlistedPublicPath("/gallery/albums/spring-2026")).toBe(true);
      expect(isAllowlistedPublicPath("/search")).toBe(false);
      expect(isAllowlistedPublicPath("/events/majlis-ihyaa/book")).toBe(false);
      for (const priv of PRIVATE_PATHS) {
        expect(isAllowlistedPublicPath(priv), `must block ${priv}`).toBe(false);
      }

      const urls = filterIndexNowUrls(
        ["/events", "/admin/users", "/chat", "/login", "/messages"],
        CANONICAL_SITE_URL,
      );
      expect(urls).toEqual([
        "https://ihyaa.is-cool.dev/events",
        "https://ihyaa.is-cool.dev/en/events",
      ]);
      expect(
        filterIndexNowUrls(["/events"], "https://ihya-preview.vercel.app"),
      ).toEqual([]);
    } finally {
      process.env.VERCEL_ENV = prevEnv.VERCEL_ENV;
      process.env.NEXT_PUBLIC_SITE_URL = prevEnv.NEXT_PUBLIC_SITE_URL;
      process.env.NEXT_PUBLIC_APP_URL = prevEnv.NEXT_PUBLIC_APP_URL;
      process.env.VERCEL_PROJECT_PRODUCTION_URL = prevEnv.VERCEL_PROJECT_PRODUCTION_URL;
    }
  });
});
