import type { Metadata } from "next";
import { cookies } from "next/headers";

import ar from "../../locales/ar.json";
import en from "../../locales/en.json";
import { SOCIAL_LINKS } from "@/config/social";

export type SiteLocale = "ar" | "en";

export const BRAND_NAME_AR = "برنامج إحياء الشبابي";
export const BRAND_NAME_EN = "Ihyaa Youth Program";

export function getSiteUrl(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "",
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "",
    "https://ihya-iacsas.vercel.app",
  ];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      const normalized = trimmed.startsWith("http") ? trimmed : `https://${trimmed}`;
      const u = new URL(normalized);
      return u.origin;
    } catch {
      continue;
    }
  }
  return "https://ihya-iacsas.vercel.app";
}

export async function getRequestLocale(): Promise<SiteLocale> {
  try {
    const store = await cookies();
    const raw = store.get("ihyaa-locale")?.value;
    return raw === "en" ? "en" : "ar";
  } catch {
    return "ar";
  }
}

export function getSeoCopy(locale: SiteLocale) {
  return locale === "en" ? en.seo : ar.seo;
}

export function formatTitle(pageTitle: string, locale: SiteLocale): string {
  const suffix = locale === "ar" ? BRAND_NAME_AR : BRAND_NAME_EN;
  return `${pageTitle} | ${suffix}`;
}

export function buildPageMetadata({
  locale,
  path,
  title,
  description,
  rawTitle,
  robots = { index: true, follow: true },
  ogImage = "/opengraph-image",
  ogType = "website",
}: {
  locale: SiteLocale;
  path: string;
  title: string;
  description: string;
  rawTitle?: boolean;
  robots?: { index: boolean; follow: boolean };
  ogImage?: string;
  ogType?: "website" | "article";
}): Metadata {
  const siteUrl = getSiteUrl();
  const canonicalPath = path === "/" ? "/" : path.replace(/\/+$/, "");
  const fullTitle = rawTitle ? title : formatTitle(title, locale);
  const ogLocale = locale === "ar" ? "ar_MA" : "en_US";
  const alternateLocale = locale === "ar" ? ["en_US"] : ["ar_MA"];
  const siteName = locale === "ar" ? BRAND_NAME_AR : BRAND_NAME_EN;

  return {
    metadataBase: new URL(siteUrl),
    title: fullTitle,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    robots,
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

export function buildOrganizationJsonLd(siteUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${siteUrl}/#organization`,
    name: BRAND_NAME_AR,
    alternateName: BRAND_NAME_EN,
    url: siteUrl,
    logo: {
      "@type": "ImageObject",
      url: `${siteUrl}/images/logo-circle.png`,
    },
    sameAs: SOCIAL_LINKS.map((s) => s.href),
  };
}

export function buildWebsiteJsonLd(siteUrl: string, locale: SiteLocale) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${siteUrl}/#website`,
    url: siteUrl,
    name: BRAND_NAME_AR,
    alternateName: BRAND_NAME_EN,
    inLanguage: locale === "ar" ? "ar-MA" : "en-US",
    publisher: {
      "@id": `${siteUrl}/#organization`,
    },
  };
}

export function buildBreadcrumbJsonLd(
  siteUrl: string,
  items: Array<{ name: string; path: string }>,
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: `${siteUrl}${item.path === "/" ? "" : item.path}` || siteUrl,
    })),
  };
}
