import type { Metadata } from "next";

import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { PageBackground } from "@/components/common/page-background";
import { SearchResultsView } from "@/components/search/search-results-view";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { JsonLd } from "@/components/seo/json-ld";
import { searchPublicSite, type SearchCategory } from "@/lib/search";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  getLocalizedPath,
  getRequestLocaleState,
  getSeoCopy,
  getSiteUrl,
} from "@/lib/seo";
import ar from "../../../locales/ar.json";
import en from "../../../locales/en.json";

export const dynamic = "force-dynamic";

const VALID_CATEGORIES = new Set<string>([
  "all",
  "event",
  "activity",
  "branch",
  "album",
  "page",
]);

export async function generateMetadata(): Promise<Metadata> {
  const { locale, urlLocale } = await getRequestLocaleState();
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    urlLocale,
    path: "/search",
    title: copy.searchTitle,
    description: copy.searchDesc,
    robots: { index: false, follow: true },
  });
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  const [params, session, { locale, urlLocale }] = await Promise.all([
    searchParams,
    auth(),
    getRequestLocaleState(),
  ]);

  const query = (params.q ?? "").trim().slice(0, 120);
  const rawCategory = (params.category ?? "all").trim().toLowerCase();
  const category = (VALID_CATEGORIES.has(rawCategory) ? rawCategory : "all") as
    | SearchCategory
    | "all";

  const initialData = await searchPublicSite({
    query,
    category,
    limit: 40,
  });

  const dict = locale === "en" ? en : ar;
  const copy = getSeoCopy(locale);
  const siteUrl = getSiteUrl();
  const localizedPath = getLocalizedPath("/search", urlLocale);

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd(
            siteUrl,
            [
              { name: dict.breadcrumbs.home, path: "/" },
              { name: dict.breadcrumbs.search, path: "/search" },
            ],
            urlLocale,
          ),
          buildWebPageJsonLd({
            siteUrl,
            path: localizedPath,
            locale,
            title: copy.searchTitle,
            description: copy.searchDesc,
            type: "SearchResultsPage",
          }),
        ]}
      />
      <GlassNavbar initialSession={session} />
      <PageBackground variant="content">
        <main className="relative z-10 mx-auto max-w-6xl px-4 pt-28 pb-20 sm:px-6 sm:pt-36">
          <Breadcrumbs items={[{ label: dict.breadcrumbs.search }]} />
          <header className="mb-8 max-w-3xl">
            <h1 className="font-display text-3xl font-bold leading-snug text-balance sm:text-4xl sm:leading-tight lg:text-5xl lg:leading-tight">
              {dict.search.title}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground sm:text-lg">
              {dict.search.subtitle}
            </p>
          </header>

          <SearchResultsView
            initialQuery={query}
            initialCategory={category}
            initialData={initialData}
          />
        </main>
        <Footer />
      </PageBackground>
    </>
  );
}
