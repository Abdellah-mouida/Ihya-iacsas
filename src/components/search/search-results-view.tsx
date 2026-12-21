"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Loader2, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLocale } from "@/i18n/locale-provider";
import { isEnglishPrefixedPath, localizePublicHref } from "@/lib/locale-links";
import {
  HighlightedText,
  saveRecentSearch,
  type SearchResponsePayload,
} from "@/components/search/site-search-dialog";
import { cn } from "@/lib/utils";

type CategoryTab = "all" | "event" | "activity" | "branch" | "album" | "page";

const CATEGORY_TABS: CategoryTab[] = [
  "all",
  "event",
  "activity",
  "branch",
  "album",
  "page",
];

export function SearchResultsView({
  initialQuery,
  initialCategory,
  initialData,
}: {
  initialQuery: string;
  initialCategory: CategoryTab;
  initialData: SearchResponsePayload;
}) {
  const { locale, t } = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const isEnUrl = isEnglishPrefixedPath(pathname);

  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<CategoryTab>(initialCategory);
  const [data, setData] = useState<SearchResponsePayload>(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const ArrowIcon = locale === "ar" ? ArrowLeft : ArrowRight;

  const [prevInitial, setPrevInitial] = useState({
    initialQuery,
    initialCategory,
    initialData,
  });
  if (
    prevInitial.initialQuery !== initialQuery ||
    prevInitial.initialCategory !== initialCategory ||
    prevInitial.initialData !== initialData
  ) {
    setPrevInitial({ initialQuery, initialCategory, initialData });
    setQuery(initialQuery);
    setCategory(initialCategory);
    setData(initialData);
  }

  const runSearch = async (nextQuery: string, nextCategory: CategoryTab) => {
    const clean = nextQuery.trim();
    const params = new URLSearchParams();
    if (clean) params.set("q", clean);
    if (nextCategory !== "all") params.set("category", nextCategory);
    const qs = params.toString();
    router.replace(
      localizePublicHref(qs ? `/search?${qs}` : "/search", isEnUrl),
    );

    if (!clean) {
      setData({
        query: "",
        normalizedQuery: "",
        total: 0,
        counts: { all: 0, event: 0, activity: 0, branch: 0, album: 0, page: 0 },
        results: [],
      });
      return;
    }

    saveRecentSearch(clean);
    setLoading(true);
    setError(false);
    try {
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(clean)}&category=${nextCategory}&limit=40`,
        { cache: "no-store" },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as SearchResponsePayload;
      setData(json);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const suggestions = [
    t("search.suggestions.ihyaa"),
    t("search.suggestions.gatherings"),
    t("search.suggestions.events"),
    t("search.suggestions.branches"),
    t("search.suggestions.training"),
    t("search.suggestions.contact"),
  ];

  return (
    <div className="space-y-8">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch(query, category);
        }}
        className="glass-strong flex flex-col gap-3 rounded-3xl border border-border/60 p-4 shadow-layered sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search.placeholder")}
            aria-label={t("search.placeholder")}
            data-testid="search-page-input"
            className="h-11 rounded-full ps-10 pe-10"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                void runSearch("", "all");
              }}
              aria-label={t("search.clear")}
              data-testid="search-page-clear"
              className="absolute end-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </div>
        <Button
          type="submit"
          className="bg-brass-gradient h-11 rounded-full px-7 font-semibold text-night"
          data-testid="search-page-submit"
        >
          {t("search.button")}
        </Button>
      </form>

      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label={t("search.title")}>
        {CATEGORY_TABS.map((tab) => {
          const active = category === tab;
          const count = data.counts[tab] ?? 0;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setCategory(tab);
                void runSearch(query, tab);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
                active
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "glass text-muted-foreground hover:text-foreground",
              )}
            >
              <span>{t(`search.categories.${tab}`)}</span>
              {query.trim() ? (
                <span className="text-xs opacity-80">({count})</span>
              ) : null}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="glass flex items-center justify-center gap-2 rounded-3xl p-12 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" aria-hidden />
          <span>{t("search.loading")}</span>
        </div>
      ) : error ? (
        <div className="glass rounded-3xl border border-destructive/40 p-8 text-center text-destructive">
          {t("search.error")}
        </div>
      ) : !query.trim() ? (
        <div className="glass rounded-3xl border border-border/60 p-8 text-center">
          <h2 className="font-heading text-xl font-bold">{t("search.promptTitle")}</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
            {t("search.promptDesc")}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {suggestions.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setQuery(item);
                  void runSearch(item, "all");
                }}
                className="rounded-full border border-border/70 bg-card/60 px-4 py-1.5 text-sm font-medium transition-colors hover:border-brass/50 hover:text-[var(--main)]"
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      ) : data.results.length === 0 ? (
        <div
          className="glass rounded-3xl border border-border/60 p-8 text-center"
          data-testid="search-empty-state"
        >
          <h2 className="font-heading text-xl font-bold">{t("search.emptyTitle")}</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
            {t("search.emptyDesc")}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {suggestions.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setQuery(item);
                  void runSearch(item, "all");
                }}
                className="rounded-full border border-border/70 bg-card/60 px-4 py-1.5 text-sm font-medium transition-colors hover:border-brass/50 hover:text-[var(--main)]"
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm font-medium text-muted-foreground" data-testid="search-results-count">
            {t("search.resultsCount").replace("{count}", String(data.results.length))}
          </p>
          <ul className="grid gap-4 md:grid-cols-2" data-testid="search-results-list">
            {data.results.map((hit) => {
              const title = locale === "ar" ? hit.titleAr : hit.titleEn;
              const desc = locale === "ar" ? hit.descriptionAr : hit.descriptionEn;
              const badge = locale === "ar" ? hit.badgeAr : hit.badgeEn;
              return (
                <li key={hit.id}>
                  <Link
                    href={localizePublicHref(hit.url, isEnUrl)}
                    className="glass group flex h-full flex-col justify-between rounded-2xl border border-border/60 p-5 shadow-layered transition-all hover:-translate-y-0.5 hover:border-brass/50"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full bg-[var(--main)]/12 px-2.5 py-0.5 text-xs font-semibold text-[var(--main)]">
                          {t(`search.categories.${hit.category}`)}
                        </span>
                        {badge ? (
                          <span className="text-xs text-muted-foreground">{badge}</span>
                        ) : null}
                      </div>
                      <h2 className="mt-3 font-heading text-lg font-bold group-hover:text-[var(--main)]">
                        <HighlightedText text={title} query={query} />
                      </h2>
                      <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                        <HighlightedText text={desc} query={query} />
                      </p>
                    </div>
                    <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-[var(--main)]">
                      <span>{localizePublicHref(hit.url, isEnUrl)}</span>
                      <ArrowIcon className="size-3.5" aria-hidden />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
