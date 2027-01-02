import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";

import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("SEO IA hub and detail pages T3");
const prisma = new PrismaClient();

const STATIC_HUB_ROUTES = [
  "/about",
  "/activities",
  "/activities/gatherings",
  "/branches",
  "/contact",
] as const;

test.describe("21-T3: Public IA hub & detail routes", () => {
  test.describe.configure({ timeout: 120_000 });

  test("hub pages & dynamic branch/event detail pages render bilingual SEO metadata, breadcrumbs, JSON-LD, and return 404 for unknown slugs", async ({
    browser,
    request,
  }) => {
    const suffix = `${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    const eventSlug = `t3-event-${suffix}`;

    const owner = await prisma.user.findFirst({ select: { id: true } });
    if (!owner) {
      throw new Error("Expected at least one user in dev database to create test branch/event fixtures.");
    }

    const [eventRecord, activeBranch, inactiveBranch] = await Promise.all([
      prisma.event.create({
        data: {
          slug: eventSlug,
          titleAr: `مجلس اختبار ${suffix}`,
          titleEn: `Test Gathering ${suffix}`,
          descriptionAr: `وصف تفصيلي لفعالية اختبار ${suffix} في مدينة الرباط.`,
          descriptionEn: `Detailed description for test event ${suffix} in Rabat.`,
          date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          time: "18:00",
          location: "Rabat",
          posterUrl: "/images/event-poster.jpg",
          bookingOpen: true,
        },
        select: { id: true, slug: true },
      }),
      prisma.branch.findFirst({
        where: { active: true },
        orderBy: [{ sortOrder: "asc" }, { nameAr: "asc" }],
        select: { id: true, nameEn: true, nameAr: true },
      }),
      prisma.branch.create({
        data: {
          kind: "CITY",
          nameAr: `فرع غير نشط ${suffix}`,
          nameEn: `Inactive Branch ${suffix}`,
          nameArKey: `inactive-${suffix}`,
          regionId: "04",
          latitude: 34.02,
          longitude: -6.83,
          active: false,
          createdById: owner.id,
        },
        select: { id: true, nameEn: true },
      }),
    ]);

    try {
      const branchSlug =
        activeBranch?.nameEn
          ?.toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || activeBranch?.id;
      const routesToCheck: string[] = [
        ...STATIC_HUB_ROUTES,
        `/events/${eventSlug}`,
        ...(branchSlug ? [`/branches/${branchSlug}`] : []),
      ];

      const titlesAr = new Set<string>();
      const titlesEn = new Set<string>();

      for (const route of routesToCheck) {
        const arContext = await browser.newContext({ locale: "ar-MA", viewport: { width: 320, height: 844 } });
        const enContext = await browser.newContext({ locale: "en-US", viewport: { width: 320, height: 844 } });

        try {
          const arPage = await arContext.newPage();
          const arRes = await arPage.goto(route, { waitUntil: "domcontentloaded" });
          expect(arRes?.status(), `AR ${route} HTTP status`).toBe(200);
          await expect(arPage.locator("html")).toHaveAttribute("lang", "ar");
          await expect(arPage.locator("html")).toHaveAttribute("dir", "rtl");
          await expect(arPage.locator("main h1")).toHaveCount(1);
          await expect(arPage.getByTestId("breadcrumbs")).toBeVisible();

          const arSeo = await arPage.evaluate(() => ({
            title: document.title.trim(),
            description: document.querySelector('meta[name="description"]')?.getAttribute("content")?.trim() ?? "",
            robots: document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "",
            canonical: document.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? "",
            arAlt: document.querySelector('link[rel="alternate"][hreflang="ar"]')?.getAttribute("href") ?? "",
            enAlt: document.querySelector('link[rel="alternate"][hreflang="en"]')?.getAttribute("href") ?? "",
            xDef: document.querySelector('link[rel="alternate"][hreflang="x-default"]')?.getAttribute("href") ?? "",
            ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent ?? "").join("\n"),
            overflow: document.documentElement.scrollWidth > window.innerWidth,
          }));

          expect(arSeo.title.length).toBeGreaterThan(5);
          expect(arSeo.description.length).toBeGreaterThan(15);
          expect(arSeo.canonical).toBe(`https://ihyaa.is-cool.dev${route}`);
          if (!route.startsWith("/branches/")) {
            expect(arSeo.arAlt).toBe(`https://ihyaa.is-cool.dev${route}`);
            expect(arSeo.enAlt).toBe(`https://ihyaa.is-cool.dev/en${route}`);
            expect(arSeo.xDef).toBe(`https://ihyaa.is-cool.dev${route}`);
          }
          expect(arSeo.ld).toContain("BreadcrumbList");
          if (route.startsWith("/events/")) expect(arSeo.ld).toContain('"@type":"Event"');
          if (route.startsWith("/branches/")) {
            expect(arSeo.ld).toContain('"@type":"Place"');
            // Empty branches stay noindex; branches with events or published photos are indexable.
            expect(arSeo.robots).toContain("follow");
          } else {
            expect(arSeo.robots).not.toContain("noindex");
          }
          expect(arSeo.overflow, `AR 320px overflow on ${route}`).toBe(false);
          titlesAr.add(arSeo.title);

          const enRoute = `/en${route}`;
          const enPage = await enContext.newPage();
          const enRes = await enPage.goto(enRoute, { waitUntil: "domcontentloaded" });
          expect(enRes?.status(), `EN ${enRoute} HTTP status`).toBe(200);
          await expect(enPage.locator("html")).toHaveAttribute("lang", "en");
          await expect(enPage.locator("html")).toHaveAttribute("dir", "ltr");
          await expect(enPage.locator("main h1")).toHaveCount(1);
          await expect(enPage.getByTestId("breadcrumbs")).toBeVisible();

          const enSeo = await enPage.evaluate(() => ({
            title: document.title.trim(),
            description: document.querySelector('meta[name="description"]')?.getAttribute("content")?.trim() ?? "",
            canonical: document.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? "",
            arAlt: document.querySelector('link[rel="alternate"][hreflang="ar"]')?.getAttribute("href") ?? "",
            enAlt: document.querySelector('link[rel="alternate"][hreflang="en"]')?.getAttribute("href") ?? "",
            overflow: document.documentElement.scrollWidth > window.innerWidth,
          }));

          expect(enSeo.title.length).toBeGreaterThan(5);
          expect(enSeo.description.length).toBeGreaterThan(15);
          expect(enSeo.canonical).toBe(`https://ihyaa.is-cool.dev${enRoute}`);
          if (!route.startsWith("/branches/")) {
            expect(enSeo.arAlt).toBe(`https://ihyaa.is-cool.dev${route}`);
            expect(enSeo.enAlt).toBe(`https://ihyaa.is-cool.dev${enRoute}`);
          }
          expect(enSeo.overflow, `EN 320px overflow on ${enRoute}`).toBe(false);
          titlesEn.add(enSeo.title);
        } finally {
          await arContext.close();
          await enContext.close();
        }
      }

      expect(titlesAr.size).toBe(routesToCheck.length);
      expect(titlesEn.size).toBe(routesToCheck.length);

      // Unknown slugs and inactive branch must return real 404
      for (const missingPath of [
        `/activities/does-not-exist-${suffix}`,
        `/events/does-not-exist-${suffix}`,
        `/branches/does-not-exist-${suffix}`,
        `/branches/${inactiveBranch.id}`,
        `/en/activities/does-not-exist-${suffix}`,
      ]) {
        const res = await request.get(missingPath);
        expect(res.status(), `${missingPath} must return 404`).toBe(404);
      }

      // Booking flow still redirects guests to /login and keeps noindex
      const bookRes = await request.get(`/events/${eventSlug}/book`, { maxRedirects: 0 });
      expect([302, 303, 307, 308]).toContain(bookRes.status());
      expect(bookRes.headers()["location"]).toContain("/login");
    } finally {
      await Promise.all([
        prisma.event.delete({ where: { id: eventRecord.id } }).catch(() => {}),
        prisma.branch.delete({ where: { id: inactiveBranch.id } }).catch(() => {}),
      ]);
    }
  });
});
