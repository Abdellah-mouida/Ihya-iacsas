import type { Metadata } from "next";
import { cookies, headers } from "next/headers";

import ar from "../../locales/ar.json";
import en from "../../locales/en.json";
import { SOCIAL_LINKS } from "@/config/social";
import { EVENT } from "@/lib/content";

export type SiteLocale = "ar" | "en";

export { CANONICAL_SITE_URL } from "./seo-constants";
import { CANONICAL_SITE_URL, LEGACY_VERCEL_HOST } from "./seo-constants";
export const BRAND_NAME_SHORT = "Ihyaa";
export const BRAND_NAME_AR = "برنامج إحياء الشبابي";
export const BRAND_NAME_EN = "Ihyaa Youth Program";
export const BRAND_ALTERNATE_NAMES = [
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
] as const;

export const PUBLIC_INDEXABLE_BASE_PATHS = [
  "/",
  "/about",
  "/activities",
  "/events",
  "/gallery",
  "/branches",
  "/contact",
  "/terms",
  "/privacy",
] as const;

export function isPreviewDeployment(): boolean {
  return process.env.VERCEL_ENV === "preview";
}

function isPreviewHostname(hostname: string): boolean {
  return hostname.endsWith(".vercel.app") && hostname !== LEGACY_VERCEL_HOST;
}

export function getSiteUrl(): string {
  if (isPreviewDeployment()) {
    return CANONICAL_SITE_URL;
  }

  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "",
    CANONICAL_SITE_URL,
  ];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      const normalized = trimmed.startsWith("http") ? trimmed : `https://${trimmed}`;
      const u = new URL(normalized);
      if (isPreviewHostname(u.hostname)) continue;
      if (u.hostname === LEGACY_VERCEL_HOST) continue;
      return u.origin;
    } catch {
      continue;
    }
  }
  return CANONICAL_SITE_URL;
}

export function normalizeBasePath(path: string): string {
  const clean = (path || "/").split(/[?#]/)[0]?.replace(/\/+$/, "") || "/";
  if (clean === "/en" || clean === "/ar") return "/";
  if (clean.startsWith("/en/")) return clean.slice(3) || "/";
  if (clean.startsWith("/ar/")) return clean.slice(3) || "/";
  return clean.startsWith("/") ? clean : `/${clean}`;
}

export function getLocalizedPath(path: string, locale: SiteLocale): string {
  const base = normalizeBasePath(path);
  if (locale === "en") {
    return base === "/" ? "/en" : `/en${base}`;
  }
  return base;
}

export type RequestLocaleState = {
  locale: SiteLocale;
  urlLocale: SiteLocale;
  explicitUrlLocale: boolean;
};

export async function getRequestLocaleState(): Promise<RequestLocaleState> {
  try {
    const headerList = await headers();
    const headerLocale = headerList.get("x-ihyaa-locale");
    if (headerLocale === "en") {
      return { locale: "en", urlLocale: "en", explicitUrlLocale: true };
    }
    if (headerLocale === "ar") {
      return { locale: "ar", urlLocale: "ar", explicitUrlLocale: true };
    }
  } catch {
    // Fall through to cookie lookup outside request headers
  }

  try {
    const store = await cookies();
    const raw = store.get("ihyaa-locale")?.value;
    return {
      locale: raw === "en" ? "en" : "ar",
      urlLocale: "ar",
      explicitUrlLocale: false,
    };
  } catch {
    return { locale: "ar", urlLocale: "ar", explicitUrlLocale: false };
  }
}

export async function getRequestLocale(): Promise<SiteLocale> {
  const state = await getRequestLocaleState();
  return state.locale;
}

export function getSeoCopy(locale: SiteLocale) {
  return locale === "en" ? en.seo : ar.seo;
}

export function formatTitle(pageTitle: string, locale: SiteLocale): string {
  const suffix = locale === "ar" ? BRAND_NAME_AR : BRAND_NAME_EN;
  return `${pageTitle} | ${suffix}`;
}

export function getSiteVerification(): Metadata["verification"] | undefined {
  const google = process.env.GOOGLE_SITE_VERIFICATION?.trim() || undefined;
  const yandex = process.env.YANDEX_VERIFICATION?.trim() || undefined;
  const bing = process.env.BING_SITE_VERIFICATION?.trim() || undefined;
  if (!google && !yandex && !bing) return undefined;

  return {
    ...(google ? { google } : {}),
    ...(yandex ? { yandex } : {}),
    ...(bing ? { other: { "msvalidate.01": bing } } : {}),
  };
}

export function buildPageMetadata({
  locale,
  urlLocale = "ar",
  path,
  title,
  description,
  rawTitle,
  robots = { index: true, follow: true },
  ogImage = "/opengraph-image",
  ogType = "website",
  includeVerification = false,
}: {
  locale: SiteLocale;
  urlLocale?: SiteLocale;
  path: string;
  title: string;
  description: string;
  rawTitle?: boolean;
  robots?: { index: boolean; follow: boolean };
  ogImage?: string;
  ogType?: "website" | "article";
  includeVerification?: boolean;
}): Metadata {
  const siteUrl = getSiteUrl();
  const basePath = normalizeBasePath(path);
  const canonicalPath = getLocalizedPath(basePath, urlLocale);
  const arPath = getLocalizedPath(basePath, "ar");
  const enPath = getLocalizedPath(basePath, "en");
  const fullTitle = rawTitle ? title : formatTitle(title, locale);
  const ogLocale = locale === "ar" ? "ar_MA" : "en_US";
  const alternateLocale = locale === "ar" ? ["en_US"] : ["ar_MA"];
  const siteName = locale === "ar" ? BRAND_NAME_AR : BRAND_NAME_EN;
  const verification = includeVerification ? getSiteVerification() : undefined;

  return {
    metadataBase: new URL(siteUrl),
    applicationName: siteName,
    title: fullTitle,
    description,
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "48x48", type: "image/x-icon" },
        { url: "/icon.png", sizes: "512x512", type: "image/png" },
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      ],
      apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
    },
    alternates: robots.index
      ? {
          canonical: canonicalPath,
          languages: {
            ar: arPath,
            en: enPath,
            "x-default": arPath,
          },
        }
      : {
          canonical: canonicalPath,
        },
    robots,
    ...(verification ? { verification } : {}),
    openGraph: {
      type: ogType,
      locale: ogLocale,
      alternateLocale,
      siteName,
      title: fullTitle,
      description,
      url: canonicalPath,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: fullTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [ogImage],
    },
  };
}

export function buildOrganizationJsonLd(
  siteUrl: string,
  branches?: Array<{ nameAr: string; nameEn?: string | null }>,
) {
  const cityNames = (branches ?? [])
    .map((b) => b.nameEn?.trim() || b.nameAr.trim())
    .filter(Boolean);
  const areaServed =
    cityNames.length > 0
      ? [
          { "@type": "Country", name: "Morocco" },
          ...cityNames.map((name) => ({ "@type": "City", name })),
        ]
      : { "@type": "Country", name: "Morocco" };

  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${siteUrl}/#organization`,
    name: BRAND_NAME_EN,
    alternateName: [BRAND_NAME_SHORT, ...BRAND_ALTERNATE_NAMES],
    description:
      "Ihyaa Youth Program (برنامج إحياء الشبابي) — a youth initiative in Morocco promoting Islamic values through educational gatherings, workshops, outings, and purposeful activities.",
    url: siteUrl,
    logo: {
      "@type": "ImageObject",
      url: `${siteUrl}/images/logo-circle.png`,
    },
    contactPoint: {
      "@type": "ContactPoint",
      telephone: EVENT.phoneHref.replace(/^tel:/, ""),
      contactType: "customer support",
      availableLanguage: ["Arabic", "English"],
    },
    areaServed,
    sameAs: SOCIAL_LINKS.map((s) => s.href),
  };
}

export function buildWebsiteJsonLd(siteUrl: string, locale: SiteLocale) {
  const searchTemplate =
    locale === "en"
      ? `${siteUrl}/en/search?q={search_term_string}`
      : `${siteUrl}/search?q={search_term_string}`;

  const localizedBrandName = locale === "ar" ? BRAND_NAME_AR : BRAND_NAME_EN;
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${siteUrl}/#website`,
    url: siteUrl,
    name: localizedBrandName,
    alternateName: [BRAND_NAME_SHORT, ...BRAND_ALTERNATE_NAMES],
    description: getSeoCopy(locale).homeDesc,
    inLanguage: locale === "ar" ? "ar-MA" : "en-US",
    publisher: {
      "@id": `${siteUrl}/#organization`,
    },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: searchTemplate,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildWebPageJsonLd({
  siteUrl,
  path,
  locale,
  title,
  description,
  type = "WebPage",
}: {
  siteUrl: string;
  path: string;
  locale: SiteLocale;
  title: string;
  description: string;
  type?: "WebPage" | "CollectionPage" | "AboutPage" | "ContactPage" | "SearchResultsPage";
}) {
  const fullUrl = `${siteUrl}${path === "/" ? "" : path}` || siteUrl;
  return {
    "@context": "https://schema.org",
    "@type": type,
    "@id": `${fullUrl}/#webpage`,
    url: fullUrl,
    name: title,
    description,
    inLanguage: locale === "ar" ? "ar-MA" : "en-US",
    isPartOf: {
      "@id": `${siteUrl}/#website`,
    },
    about: {
      "@id": `${siteUrl}/#organization`,
    },
  };
}

export function buildEventJsonLd({
  siteUrl,
  locale,
  urlLocale,
  event,
}: {
  siteUrl: string;
  locale: SiteLocale;
  urlLocale: SiteLocale;
  event: {
    id: string;
    slug?: string | null;
    titleAr: string;
    titleEn?: string | null;
    descriptionAr?: string | null;
    descriptionEn?: string | null;
    date: Date | string;
    location: string;
    posterUrl?: string | null;
    ended?: boolean;
  };
}) {
  const slugOrId = event.slug || event.id;
  const localizedUrl = `${siteUrl}${getLocalizedPath(`/events/${slugOrId}`, urlLocale)}`;
  const startDate =
    event.date instanceof Date ? event.date.toISOString() : String(event.date);

  return {
    "@context": "https://schema.org",
    "@type": "Event",
    "@id": localizedUrl,
    name: locale === "ar" ? event.titleAr : event.titleEn || event.titleAr,
    description:
      (locale === "ar"
        ? event.descriptionAr
        : event.descriptionEn || event.descriptionAr) || undefined,
    startDate,
    inLanguage: locale === "ar" ? "ar-MA" : "en-US",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: event.ended
      ? "https://schema.org/EventCompleted"
      : "https://schema.org/EventScheduled",
    location: {
      "@type": "Place",
      name: event.location,
      address: {
        "@type": "PostalAddress",
        addressLocality: event.location,
        addressCountry: "MA",
      },
    },
    image: event.posterUrl
      ? [
          event.posterUrl.startsWith("http")
            ? event.posterUrl
            : `${siteUrl}${event.posterUrl}`,
        ]
      : [`${siteUrl}/events/opengraph-image`],
    url: localizedUrl,
    organizer: {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: locale === "ar" ? BRAND_NAME_AR : BRAND_NAME_EN,
      url: siteUrl,
    },
  };
}

export function buildBranchPlaceJsonLd({
  siteUrl,
  locale,
  urlLocale,
  branch,
  regionName,
}: {
  siteUrl: string;
  locale: SiteLocale;
  urlLocale: SiteLocale;
  branch: {
    slug: string;
    nameAr: string;
    nameEn?: string | null;
    latitude: number;
    longitude: number;
  };
  regionName: string;
}) {
  const localizedUrl = `${siteUrl}${getLocalizedPath(`/branches/${branch.slug}`, urlLocale)}`;
  const name =
    locale === "ar"
      ? `${BRAND_NAME_AR} — ${branch.nameAr}`
      : `${BRAND_NAME_EN} — ${branch.nameEn || branch.nameAr}`;

  return {
    "@context": "https://schema.org",
    "@type": "Place",
    "@id": `${localizedUrl}/#place`,
    name,
    url: localizedUrl,
    address: {
      "@type": "PostalAddress",
      addressLocality: locale === "ar" ? branch.nameAr : branch.nameEn || branch.nameAr,
      addressRegion: regionName,
      addressCountry: "MA",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: branch.latitude,
      longitude: branch.longitude,
    },
  };
}

export function buildBreadcrumbJsonLd(
  siteUrl: string,
  items: Array<{ name: string; path: string }>,
  urlLocale: SiteLocale = "ar",
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => {
      const localized = getLocalizedPath(item.path, urlLocale);
      return {
        "@type": "ListItem",
        position: idx + 1,
        name: item.name,
        item: `${siteUrl}${localized === "/" ? "" : localized}` || siteUrl,
      };
    }),
  };
}
