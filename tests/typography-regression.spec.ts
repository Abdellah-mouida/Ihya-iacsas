import { expect, test } from "@playwright/test";
import { randomBytes } from "node:crypto";

import { prisma } from "../src/lib/prisma";
import { assertDevBranchDatabase } from "./helpers/dev-guard";
import { ensureTestUser, loginAs } from "./helpers/admin-auth";

assertDevBranchDatabase("Typography regression test");

const VERIFIED_VERSE_AR = "أَوَمَن كَانَ مَيۡتࣰا فَأَحۡيَيۡنَـٰهُ";
const THEMES = ["light", "sunset", "amoled", "black"] as const;

const SYSTEM_FALLBACK_FAMILIES = [
  "Liberation Sans",
  "Liberation Serif",
  "DejaVu Sans",
  "DejaVu Serif",
  "Arial",
  "Times New Roman",
  "Noto Sans",
];

function assertNoSystemFallback(
  fonts: Array<{ familyName: string; isCustomFont: boolean; glyphCount: number }>,
  label: string,
) {
  expect(fonts.length, `${label} must render at least one font`).toBeGreaterThan(0);
  const sys = fonts.filter(
    (f) => !f.isCustomFont || SYSTEM_FALLBACK_FAMILIES.includes(f.familyName),
  );
  expect(
    sys,
    `${label} unexpectedly fell back to system font(s): ${JSON.stringify(fonts)}`,
  ).toEqual([]);
}

test.describe("Typography System & Quranic Uthmani Regression", () => {
  test.describe.configure({ timeout: 240_000 });

  const adminUser = {
    email: `typo.admin.${randomBytes(10).toString("hex")}@example.test`,
    password: `Typo-${randomBytes(16).toString("base64url")}!`,
    fullName: "مسؤول اختبار الخطوط",
    role: "ADMIN" as const,
  };

  test.beforeAll(async () => {
    test.setTimeout(60_000);
    await ensureTestUser(adminUser);
  });

  test.afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: adminUser.email },
    });
  });

  test("Arabic & English public, auth, and error pages render intended web fonts without system fallback or vertical clipping", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const arPages = [
      { path: "/", hasQuran: true, displayH1: false },
      { path: "/about", hasQuran: true, displayH1: true },
      { path: "/activities", hasQuran: false, displayH1: true },
      { path: "/activities/gatherings", hasQuran: false, displayH1: true },
      { path: "/events", hasQuran: false, displayH1: true },
      { path: "/branches", hasQuran: false, displayH1: true },
      { path: "/contact", hasQuran: false, displayH1: true },
      { path: "/login", hasQuran: false, displayH1: false },
      { path: "/signup", hasQuran: false, displayH1: false },
      { path: "/terms", hasQuran: false, displayH1: true },
      { path: "/privacy", hasQuran: false, displayH1: true },
      { path: "/does-not-exist-typography-check", hasQuran: false, displayH1: false },
    ] as const;

    const context = await browser.newContext({
      locale: "ar-MA",
      viewport: { width: 1280, height: 900 },
    });
    await context.addInitScript(() => {
      localStorage.setItem("ihyaa-locale", "ar");
      document.cookie = "ihyaa-locale=ar; path=/";
    });

    try {
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send("DOM.enable");
      await cdp.send("CSS.enable");

      for (const spec of arPages) {
        await page.goto(spec.path, { waitUntil: "networkidle" });
        await page.evaluate(() => document.fonts.ready);

        const state = await page.evaluate(() => {
          const html = document.documentElement;
          const errors = [...document.fonts].filter((f) => f.status === "error");
          const sansEls = [...document.querySelectorAll(".font-sans")];
          const sansFamilies = sansEls.map((el) => getComputedStyle(el).fontFamily);
          const overflow = html.scrollWidth > window.innerWidth;
          return {
            lang: html.lang,
            dir: html.dir,
            overflow,
            errorCount: errors.length,
            htmlFontFamily: getComputedStyle(html).fontFamily,
            sansFamilies,
          };
        });

        expect(state.lang, `${spec.path} lang`).toBe("ar");
        expect(state.dir, `${spec.path} dir`).toBe("rtl");
        expect(state.overflow, `${spec.path} horizontal overflow`).toBe(false);
        expect(state.errorCount, `${spec.path} font load errors`).toBe(0);
        for (const elFf of state.sansFamilies) {
          expect(elFf, `${spec.path} .font-sans must prioritize Montserrat with IBM Plex Sans Arabic fallback`).toContain(
            "Montserrat",
          );
          expect(elFf, `${spec.path} .font-sans must include IBM Plex Sans Arabic fallback`).toContain(
            "IBM Plex Sans Arabic",
          );
        }
        expect(state.htmlFontFamily).toContain("Montserrat");

        const doc = await cdp.send("DOM.getDocument", { depth: -1 });
        for (const sel of [
          "h1",
          "main p",
          "main a.rounded-full span, main button[type='submit']",
          "footer p",
        ]) {
          const node = await cdp.send("DOM.querySelector", {
            nodeId: doc.root.nodeId,
            selector: sel,
          });
          if (!node?.nodeId) continue;
          const isVisible = await page.evaluate((selector) => {
            const el = document.querySelector<HTMLElement>(selector);
            if (!el || (el.textContent || "").trim().length === 0) return false;
            el.scrollIntoView({ block: "center", behavior: "instant" });
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          }, sel);
          if (!isVisible) continue;
          const pf = await cdp.send("CSS.getPlatformFontsForNode", {
            nodeId: node.nodeId,
          });
          assertNoSystemFallback(pf.fonts, `${spec.path} ${sel}`);
          if (sel === "h1" && spec.path === "/") {
            const h1Clip = await page.evaluate(() => {
              const h1 = document.querySelector<HTMLElement>("#home h1");
              if (!h1) return null;
              const inner = h1.querySelector<HTMLElement>("span:last-child") ?? h1;
              return {
                h1ScrollH: h1.scrollHeight,
                h1ClientH: h1.clientHeight,
                innerScrollH: inner.scrollHeight,
                innerClientH: inner.clientHeight,
                overflowY: getComputedStyle(inner).overflowY,
              };
            });
            expect(h1Clip).not.toBeNull();
            expect(h1Clip!.innerScrollH).toBeLessThanOrEqual(h1Clip!.innerClientH + 1);
          }
        }

        if (spec.hasQuran) {
          const quranNode = await cdp.send("DOM.querySelector", {
            nodeId: doc.root.nodeId,
            selector: spec.path === "/" ? "[data-testid='hero-fold-piece']" : ".font-quran",
          });
          expect(quranNode?.nodeId, `${spec.path} Quran node missing`).toBeTruthy();
          const quranPf = await cdp.send("CSS.getPlatformFontsForNode", {
            nodeId: quranNode.nodeId,
          });
          assertNoSystemFallback(quranPf.fonts, `${spec.path} Quran text`);
          expect(
            quranPf.fonts.every((f) => f.postScriptName === "Amiri-Bold"),
            `${spec.path} Quran text must render strictly with Amiri-Bold, got ${JSON.stringify(quranPf.fonts)}`,
          ).toBe(true);

          const verseChecks = await page.evaluate(() => {
            const el =
              document.querySelector("[data-testid='hero-verse']") ??
              document.querySelector(".font-quran");
            if (!el) return null;
            const cs = getComputedStyle(el);
            const lh = Number.parseFloat(cs.lineHeight);
            const fs = Number.parseFloat(cs.fontSize);
            return {
              text: (el.textContent || "").trim(),
              fontWeight: cs.fontWeight,
              letterSpacing: cs.letterSpacing,
              lhRatio: fs > 0 ? lh / fs : 0,
            };
          });

          expect(verseChecks).not.toBeNull();
          expect(verseChecks!.text).toContain(VERIFIED_VERSE_AR);
          expect(verseChecks!.fontWeight).toBe("700");
          expect(verseChecks!.lhRatio, `${spec.path} Quran line-height ratio`).toBeGreaterThanOrEqual(
            1.75,
          );
        }
      }
    } finally {
      await context.close();
    }

    // English LTR checks: Montserrat primary UI & headings
    const enContext = await browser.newContext({
      locale: "en-US",
      viewport: { width: 1280, height: 900 },
    });
    await enContext.addInitScript(() => {
      localStorage.setItem("ihyaa-locale", "en");
      document.cookie = "ihyaa-locale=en; path=/";
    });
    try {
      const page = await enContext.newPage();
      const cdp = await enContext.newCDPSession(page);
      await cdp.send("DOM.enable");
      await cdp.send("CSS.enable");

      for (const path of ["/en", "/en/about", "/en/activities", "/en/contact", "/login"]) {
        await page.goto(path, { waitUntil: "networkidle" });
        await page.evaluate(() => document.fonts.ready);

        const state = await page.evaluate(() => ({
          lang: document.documentElement.lang,
          dir: document.documentElement.dir,
          overflow: document.documentElement.scrollWidth > window.innerWidth,
        }));
        expect(state.lang).toBe("en");
        expect(state.dir).toBe("ltr");
        expect(state.overflow).toBe(false);

        if (path === "/en") {
          const enHeroClip = await page.evaluate(() => {
            const h1 = document.querySelector<HTMLElement>("#home h1");
            if (!h1) return null;
            const inner = h1.querySelector<HTMLElement>("span:last-child") ?? h1;
            const cs = getComputedStyle(inner);
            return {
              scrollH: inner.scrollHeight,
              clientH: inner.clientHeight,
              lineHeight: Number.parseFloat(cs.lineHeight),
              fontSize: Number.parseFloat(cs.fontSize),
            };
          });
          expect(enHeroClip).not.toBeNull();
          expect(enHeroClip!.scrollH).toBeLessThanOrEqual(enHeroClip!.clientH + 1);
          expect(enHeroClip!.lineHeight).toBeGreaterThan(enHeroClip!.fontSize);
        }

        const doc = await cdp.send("DOM.getDocument", { depth: -1 });
        for (const sel of ["h1", "main p"]) {
          const node = await cdp.send("DOM.querySelector", {
            nodeId: doc.root.nodeId,
            selector: sel,
          });
          if (!node?.nodeId) continue;
          const pf = await cdp.send("CSS.getPlatformFontsForNode", { nodeId: node.nodeId });
          assertNoSystemFallback(pf.fonts, `${path} ${sel}`);
          expect(pf.fonts.some((f) => f.familyName.includes("Montserrat"))).toBe(true);
        }
      }
    } finally {
      await enContext.close();
    }
  });

  test("Quranic verse & Arabic typography remain intact across all 4 themes, mobile 360px, and admin dashboard", async ({
    browser,
  }) => {
    for (const theme of THEMES) {
      const context = await browser.newContext({
        locale: "ar-MA",
        viewport: { width: 360, height: 840 },
      });
      await context.addInitScript((th) => {
        localStorage.setItem("ihyaa-locale", "ar");
        localStorage.setItem("ihyaa-theme", th);
        document.cookie = "ihyaa-locale=ar; path=/";
        document.cookie = `ihyaa-theme=${th}; path=/`;
      }, theme);

      try {
        const page = await context.newPage();
        const cdp = await context.newCDPSession(page);
        await cdp.send("DOM.enable");
        await cdp.send("CSS.enable");

        await page.goto("/", { waitUntil: "networkidle" });
        await page.evaluate(() => document.fonts.ready);

        const doc = await cdp.send("DOM.getDocument", { depth: -1 });
        const verseNode = await cdp.send("DOM.querySelector", {
          nodeId: doc.root.nodeId,
          selector: "[data-testid='hero-fold-piece']",
        });
        expect(verseNode?.nodeId).toBeTruthy();
        const versePf = await cdp.send("CSS.getPlatformFontsForNode", { nodeId: verseNode.nodeId });
        assertNoSystemFallback(versePf.fonts, `home ${theme} mobile Quran`);
        expect(versePf.fonts.every((f) => f.postScriptName === "Amiri-Bold")).toBe(true);

        const noClip = await page.evaluate(() => {
          const v = document.querySelector<HTMLElement>("[data-testid='hero-verse']");
          if (!v) return false;
          const overflow = document.documentElement.scrollWidth > window.innerWidth;
          return !overflow && v.getBoundingClientRect().height >= 40;
        });
        expect(noClip, `Mobile 360px ${theme} hero verse unclipped`).toBe(true);
      } finally {
        await context.close();
      }
    }

    // Authenticated Admin & Profile Arabic rendering check
    const adminCtx = await browser.newContext({
      locale: "ar-MA",
      viewport: { width: 1280, height: 900 },
    });
    await adminCtx.addInitScript(() => {
      localStorage.setItem("ihyaa-locale", "ar");
      document.cookie = "ihyaa-locale=ar; path=/";
    });
    try {
      const page = await adminCtx.newPage();
      await loginAs(page, adminUser, "/admin");
      await expect(page).toHaveURL(/\/admin$/, { timeout: 30_000 });
      await page.evaluate(() => document.fonts.ready);

      const cdp = await adminCtx.newCDPSession(page);
      await cdp.send("DOM.enable");
      await cdp.send("CSS.enable");
      const doc = await cdp.send("DOM.getDocument", { depth: -1 });
      const h1Node = await cdp.send("DOM.querySelector", { nodeId: doc.root.nodeId, selector: "h1" });
      expect(h1Node?.nodeId).toBeTruthy();
      const h1Pf = await cdp.send("CSS.getPlatformFontsForNode", { nodeId: h1Node.nodeId });
      assertNoSystemFallback(h1Pf.fonts, "/admin h1");

      await page.goto("/profile", { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      const doc2 = await cdp.send("DOM.getDocument", { depth: -1 });
      const pH1 = await cdp.send("DOM.querySelector", { nodeId: doc2.root.nodeId, selector: "h1" });
      expect(pH1?.nodeId).toBeTruthy();
      const pH1Pf = await cdp.send("CSS.getPlatformFontsForNode", { nodeId: pH1.nodeId });
      assertNoSystemFallback(pH1Pf.fonts, "/profile h1");
    } finally {
      await adminCtx.close();
    }
  });
});
