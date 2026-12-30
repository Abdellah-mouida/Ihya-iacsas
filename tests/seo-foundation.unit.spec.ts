import { expect, test } from "@playwright/test";

import {
  isLocalizablePublicPath,
  localizePublicHref,
  stripEnglishPrefix,
} from "../src/lib/locale-links";
import {
  getActivityBySlug,
  getActivityCatalog,
  getPublicBranchSlug,
} from "../src/lib/public-catalog";
import {
  buildOrganizationJsonLd,
  buildPageMetadata,
  buildWebsiteJsonLd,
  CANONICAL_SITE_URL,
  PUBLIC_INDEXABLE_BASE_PATHS,
} from "../src/lib/seo";
import { expandBrandSearchTerms } from "../src/lib/search";

test.describe("T1: SEO foundation, localizable routes, catalog & Schema.org", () => {
  test("localizable public routes cover IA pages and exclude private/booking paths", () => {
    const publicPaths = [
      "/",
      "/about",
      "/activities",
      "/activities/gatherings",
      "/events",
      "/events/majlis-ihyaa",
      "/gallery",
      "/gallery/albums/spring-2026",
      "/branches",
      "/branches/marrakech",
      "/contact",
      "/search",
      "/terms",
      "/privacy",
    ];
    for (const p of publicPaths) {
      expect(isLocalizablePublicPath(p), p).toBe(true);
    }

    expect(localizePublicHref("/about", true)).toBe("/en/about");
    expect(localizePublicHref("/activities/gatherings", true)).toBe("/en/activities/gatherings");
    expect(localizePublicHref("/events/majlis-ihyaa", true)).toBe("/en/events/majlis-ihyaa");
    expect(localizePublicHref("/branches/marrakech", true)).toBe("/en/branches/marrakech");
    expect(localizePublicHref("/search?q=ihyaa", true)).toBe("/en/search?q=ihyaa");
    expect(localizePublicHref("/about", false)).toBe("/about");

    // Private and booking paths must stay unprefixed
    for (const priv of [
      "/events/majlis-ihyaa/book",
      "/events/book",
      "/book",
      "/login",
      "/signup",
      "/admin",
      "/profile",
      "/chat",
    ]) {
      expect(isLocalizablePublicPath(priv), `must exclude ${priv}`).toBe(false);
      expect(localizePublicHref(priv, true), `must not prefix ${priv}`).toBe(priv);
    }

    expect(stripEnglishPrefix("/en/activities/gatherings")).toBe("/activities/gatherings");
    expect(stripEnglishPrefix("/en")).toBe("/");
  });

  test("public catalog resolves the 4 activity pillars and deterministic branch slugs", () => {
    const catalog = getActivityCatalog();
    expect(catalog.map((a) => a.slug)).toEqual([
      "gatherings",
      "outings",
      "dialogues",
      "training",
    ]);

    const gatherings = getActivityBySlug("gatherings");
    expect(gatherings).not.toBeNull();
    expect(gatherings?.image).toBeTruthy();
    expect(getActivityBySlug("non-existent-pillar")).toBeNull();

    expect(
      getPublicBranchSlug({
        id: "branch-marrakech",
        geoId: "marrakech",
        nameEn: "Marrakech",
        nameAr: "مراكش",
      }),
    ).toBe("marrakech");

    expect(
      getPublicBranchSlug({
        id: "branch-foum-zguid",
        geoId: null,
        nameEn: "Foum Zguid",
        nameAr: "فم زكيد",
      }),
    ).toBe("foum-zguid");
  });

  test("Schema.org Organization & WebSite JSON-LD and metadata alternates are valid", () => {
    expect(PUBLIC_INDEXABLE_BASE_PATHS).toEqual(
      expect.arrayContaining([
        "/",
        "/about",
        "/activities",
        "/events",
        "/gallery",
        "/branches",
        "/contact",
        "/terms",
        "/privacy",
      ]),
    );
    expect(PUBLIC_INDEXABLE_BASE_PATHS).not.toContain("/search");

    const org = buildOrganizationJsonLd(CANONICAL_SITE_URL, [
      { nameAr: "مراكش", nameEn: "Marrakech" },
    ]);
    expect(org.name).toBe("Ihyaa Youth Program");
    expect(org.alternateName).toEqual(
      expect.arrayContaining([
        "Ihyaa",
        "Ihyaa Youth Program",
        "Ihyaa Program",
        "Ihyaa Chababi",
        "Ihyaa Youth Initiative",
        "Ihyaa Morocco",
        "Ihyaa Youth Organization",
        "برنامج إحياء الشبابي",
        "برنامج إحياء",
        "إحياء الشبابي",
        "إحياء",
        "مبادرة إحياء الشبابية",
        "برنامج إحياء الشبابي بالمغرب",
      ]),
    );
    expect(org.alternateName).not.toContain("is-cool.dev");
    expect(org.url).toBe(CANONICAL_SITE_URL);
    expect(org.sameAs).toHaveLength(3);

    const website = buildWebsiteJsonLd(CANONICAL_SITE_URL, "ar");
    expect(website.name).toBe("برنامج إحياء الشبابي");
    expect(website.alternateName).toEqual(org.alternateName);
    expect(website.description).toBeTruthy();
    expect(website.potentialAction["@type"]).toBe("SearchAction");
    expect(website.potentialAction.target.urlTemplate).toBe(
      `${CANONICAL_SITE_URL}/search?q={search_term_string}`,
    );

    const websiteEn = buildWebsiteJsonLd(CANONICAL_SITE_URL, "en");
    expect(websiteEn.name).toBe("Ihyaa Youth Program");

    expect(expandBrandSearchTerms("Ihyaa Morocco")).toContain("ihyaa");
    expect(expandBrandSearchTerms("Ihyaa Youth Initiative")).toContain("ihyaa");
    expect(expandBrandSearchTerms("مُبَادَرَةُ إِحْيَاءَ الشَّبَابِيَّة")).toContain("احياء");
    expect(expandBrandSearchTerms("برنامج إحياء الشبابي بالمغرب")).toContain("ihyaa");

    const meta = buildPageMetadata({
      locale: "en",
      urlLocale: "en",
      path: "/about",
      title: "About Ihyaa",
      description:
        "Learn about Ihyaa Youth Program in Morocco, our mission, educational pillars, and youth gatherings across Moroccan cities.",
    });
    expect(meta.applicationName).toBe("Ihyaa Youth Program");
    expect(meta.openGraph && "siteName" in meta.openGraph ? meta.openGraph.siteName : undefined).toBe("Ihyaa Youth Program");
    expect(meta.alternates?.canonical).toBe("/en/about");
    expect(meta.alternates?.languages).toEqual({
      ar: "/about",
      en: "/en/about",
      "x-default": "/about",
    });
  });
});
