import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";

import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("Multilingual search experience T4");
const prisma = new PrismaClient();

test.describe("21-T4: Multilingual AR/EN site search", () => {
  test.describe.configure({ timeout: 120_000 });

  test("normalizes Arabic/English brand & alias queries and excludes private/draft records", async ({
    request,
  }) => {
    const suffix = `${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
    const owner = await prisma.user.findFirst({ select: { id: true } });
    if (!owner) {
      throw new Error("Expected at least one user in dev database to create test fixtures.");
    }

    const secretMarker = `PrivateLeakMarker${suffix}`;
    const [draftAlbum, inactiveBranch] = await Promise.all([
      prisma.album.create({
        data: {
          slug: `draft-search-${suffix}`,
          nameAr: `ألبوم خاص ${secretMarker}`,
          nameEn: `Secret Draft Album ${secretMarker}`,
          published: false,
        },
        select: { id: true },
      }),
      prisma.branch.create({
        data: {
          kind: "CITY",
          nameAr: `فرع مخفي ${secretMarker}`,
          nameEn: `Hidden Branch ${secretMarker}`,
          nameArKey: `hidden-search-${suffix}`,
          regionId: "04",
          latitude: 34.02,
          longitude: -6.83,
          active: false,
          createdById: owner.id,
        },
        select: { id: true },
      }),
    ]);

    try {
      const queries = [
        "إِحْيَاءُ",
        "احياء",
        "إحياء الشبابي",
        "برنامج إحياء الشبابي",
        "مبادرة إحياء الشبابية",
        "Ihyaa",
        "Ihyaa Program",
        "Ihyaa Chababi",
        "Ihyaa Youth Program",
        "Ihyaa Morocco",
        "Ihyaa Youth Initiative",
      ];

      for (const q of queries) {
        const [webRes, v1Res] = await Promise.all([
          request.get(`/api/search?q=${encodeURIComponent(q)}`),
          request.get(`/api/v1/search?q=${encodeURIComponent(q)}`),
        ]);
        expect(webRes.status(), `/api/search ${q}`).toBe(200);
        expect(v1Res.status(), `/api/v1/search ${q}`).toBe(200);

        const webJson = await webRes.json();
        const v1Json = await v1Res.json();
        expect(webJson.total, `/api/search total for ${q}`).toBeGreaterThan(0);
        expect(v1Json.total, `/api/v1/search total for ${q}`).toBeGreaterThan(0);

        const serialized = JSON.stringify(webJson);
        expect(serialized).not.toContain(secretMarker);
        expect(serialized).not.toContain("email");
        expect(serialized).not.toContain("passwordHash");
      }

      // Direct query for the draft/inactive marker must return zero hits
      const leakRes = await request.get(`/api/search?q=${encodeURIComponent(secretMarker)}`);
      expect(leakRes.status()).toBe(200);
      const leakJson = await leakRes.json();
      expect(leakJson.total).toBe(0);
      expect(leakJson.results).toEqual([]);
    } finally {
      await Promise.all([
        prisma.album.delete({ where: { id: draftAlbum.id } }).catch(() => {}),
        prisma.branch.delete({ where: { id: inactiveBranch.id } }).catch(() => {}),
      ]);
    }
  });

  test("navbar dialog & /search page work in Arabic RTL and English LTR across desktop and 320px mobile", async ({
    browser,
  }) => {
    const arDesktop = await browser.newContext({ locale: "ar-MA", viewport: { width: 1280, height: 800 } });
    try {
      const page = await arDesktop.newPage();
      await page.goto("/", { waitUntil: "networkidle" });
      await page.getByTestId("navbar-search-btn").click();
      await expect(page.getByTestId("site-search-dialog")).toBeVisible();

      const input = page.getByTestId("site-search-input");
      await input.fill("لقاءات");
      await expect(page.getByTestId("site-search-results")).toBeVisible({ timeout: 15_000 });
      await expect(page.locator("[data-testid='site-search-results'] mark").first()).toBeVisible();

      await page.getByTestId("site-search-clear").click();
      await expect(input).toHaveValue("");

      await input.fill("إحياء");
      await expect(page.getByTestId("site-search-results")).toBeVisible({ timeout: 15_000 });
      await input.press("ArrowDown");
      await input.press("Escape");
      await expect(page.getByTestId("site-search-dialog")).toHaveCount(0);

      await page.goto("/search?q=%D8%A5%D8%AD%D9%8A%D8%A7%D8%A1", { waitUntil: "domcontentloaded" });
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.locator("main h1")).toHaveCount(1);
      await expect(page.locator("meta[name='robots']")).toHaveAttribute("content", /noindex/i);
      await expect(page.locator("main mark").first()).toBeVisible();

      // Nonsense query renders helpful empty-state suggestions
      await page.goto("/search?q=zzzznonexistentquery99999", { waitUntil: "domcontentloaded" });
      await expect(page.getByText(/لم نجد نتائج|No matching results/)).toBeVisible();
    } finally {
      await arDesktop.close();
    }

    const enMobile = await browser.newContext({ locale: "en-US", viewport: { width: 320, height: 844 } });
    try {
      const page = await enMobile.newPage();
      await page.goto("/en", { waitUntil: "load" });
      const menuBtn = page.getByTestId("navbar-mobile-menu-btn");
      await expect(menuBtn).toBeVisible();
      await expect(async () => {
        if ((await menuBtn.getAttribute("aria-expanded")) !== "true") {
          await menuBtn.click();
        }
        await expect(menuBtn).toHaveAttribute("aria-expanded", "true");
      }).toPass({ timeout: 10_000 });
      await expect(page.getByTestId("navbar-mobile-search-btn")).toBeVisible({ timeout: 10_000 });
      await page.getByTestId("navbar-mobile-search-btn").click();
      await expect(page.getByTestId("site-search-dialog")).toBeVisible();

      await page.getByTestId("site-search-input").fill("Ihyaa");
      await expect(page.getByTestId("site-search-results")).toBeVisible({ timeout: 15_000 });
      await page.getByTestId("site-search-close").click();

      await page.goto("/en/search?q=Ihyaa", { waitUntil: "domcontentloaded" });
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(overflow).toBe(false);
    } finally {
      await enMobile.close();
    }
  });
});
