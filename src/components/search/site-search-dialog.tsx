"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Loader2,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLocale } from "@/i18n/locale-provider";
import { isEnglishPrefixedPath, localizePublicHref } from "@/lib/locale-links";
import { cn } from "@/lib/utils";

export interface SearchHit {
  id: string;
  category: "event" | "activity" | "branch" | "album" | "page";
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  url: string;
  badgeAr?: string;
  badgeEn?: string;
  score: number;
}

export interface SearchResponsePayload {
  query: string;
  normalizedQuery: string;
  total: number;
  counts: Record<"all" | "event" | "activity" | "branch" | "album" | "page", number>;
  results: SearchHit[];
}

const RECENT_STORAGE_KEY = "ihyaa-recent-searches";
const MAX_RECENT = 5;

export function readRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function saveRecentSearch(term: string): string[] {
  if (typeof window === "undefined") return [];
  const clean = term.trim().slice(0, 80);
  if (clean.length < 2) return readRecentSearches();
  const next = [clean, ...readRecentSearches().filter((item) => item !== clean)].slice(
    0,
    MAX_RECENT,
  );
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function clearRecentSearches(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(RECENT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function HighlightedText({
  text,
  query,
}: {
  text: string;
  query: string;
}) {
  const tokens = useMemo(
    () =>
      query
        .trim()
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2)
        .slice(0, 5),
    [query],
  );

  if (!tokens.length) return <>{text}</>;
  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, idx) => {
        const isMatch = tokens.some(
          (t) => part.toLowerCase() === t.toLowerCase(),
        );
        return isMatch ? (
          <mark
            key={`${part}-${idx}`}
            className="rounded bg-brass/25 px-0.5 text-foreground"
          >
            {part}
          </mark>
        ) : (
          <span key={`${part}-${idx}`}>{part}</span>
        );
      })}
    </>
  );
}

export function SiteSearchDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { locale, t } = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const isEnUrl = isEnglishPrefixedPath(pathname);
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [data, setData] = useState<SearchResponsePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recent, setRecent] = useState<string[]>(() => readRecentSearches());

  const ArrowIcon = locale === "ar" ? ArrowLeft : ArrowRight;

  const suggestions = useMemo(
    () => [
      t("search.suggestions.ihyaa"),
      t("search.suggestions.gatherings"),
      t("search.suggestions.events"),
      t("search.suggestions.branches"),
      t("search.suggestions.training"),
    ],
    [t],
  );

  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => {
      setRecent(readRecentSearches());
      inputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    const clean = query.trim();
    if (!open || !clean) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(false);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(clean)}&limit=8`,
          { signal: controller.signal, cache: "no-store" },
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as SearchResponsePayload;
        setData(json);
        setActiveIndex(json.results.length > 0 ? 0 : -1);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError(true);
        }
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const navigateToSearchPage = useCallback(
    (term: string) => {
      const clean = term.trim();
      if (!clean) return;
      setRecent(saveRecentSearch(clean));
      onOpenChange(false);
      router.push(
        localizePublicHref(`/search?q=${encodeURIComponent(clean)}`, isEnUrl),
      );
    },
    [isEnUrl, onOpenChange, router],
  );

  const navigateToHit = useCallback(
    (hit: SearchHit) => {
      if (query.trim()) {
        setRecent(saveRecentSearch(query));
      }
      onOpenChange(false);
      router.push(localizePublicHref(hit.url, isEnUrl));
    },
    [isEnUrl, onOpenChange, query, router],
  );

  if (!open) return null;

  const hits = data?.results ?? [];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-night/55 p-3 pt-16 backdrop-blur-md sm:p-6 sm:pt-24"
      role="dialog"
      aria-modal="true"
      aria-label={t("search.title")}
      data-testid="site-search-dialog"
      onClick={(e) => {
        if (e.target === e.currentTarget) onOpenChange(false);
      }}
    >
      <div className="glass-strong w-full max-w-2xl overflow-hidden rounded-3xl border border-border/70 bg-background/95 shadow-layered">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (activeIndex >= 0 && hits[activeIndex]) {
              navigateToHit(hits[activeIndex]);
            } else {
              navigateToSearchPage(query);
            }
          }}
          className="flex items-center gap-2 border-b border-border/60 px-4 py-3"
        >
          <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <Input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => {
              const nextVal = e.target.value;
              setQuery(nextVal);
              if (!nextVal.trim()) {
                setData(null);
                setLoading(false);
                setError(false);
                setActiveIndex(-1);
              }
            }}
            onKeyDown={(e) => {
              if (!hits.length) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((prev) => (prev + 1) % hits.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((prev) => (prev <= 0 ? hits.length - 1 : prev - 1));
              }
            }}
            placeholder={t("search.placeholder")}
            aria-label={t("search.placeholder")}
            data-testid="site-search-input"
            className="h-10 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0"
          />
          {query ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                setQuery("");
                setData(null);
                inputRef.current?.focus();
              }}
              aria-label={t("search.clear")}
              data-testid="site-search-clear"
              className="size-9 rounded-full"
            >
              <X className="size-4" />
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onOpenChange(false)}
            aria-label={t("search.closeSearch")}
            data-testid="site-search-close"
            className="size-9 rounded-full"
          >
            <X className="size-4" />
          </Button>
        </form>

        <div className="max-h-[65vh] overflow-y-auto p-4">
          {!query.trim() ? (
            <div className="space-y-5">
              <div>
                <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Sparkles className="size-3.5 text-brass" aria-hidden />
                  <span>{t("search.suggestionsTitle")}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setQuery(item)}
                      className="rounded-full border border-border/70 bg-card/60 px-3.5 py-1.5 text-sm font-medium transition-colors hover:border-brass/50 hover:text-[var(--main)]"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              {recent.length > 0 ? (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <Clock className="size-3.5" aria-hidden />
                      <span>{t("search.recentTitle")}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        clearRecentSearches();
                        setRecent([]);
                      }}
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <Trash2 className="size-3" aria-hidden />
                      <span>{t("search.clearRecent")}</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recent.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setQuery(item)}
                        className="rounded-full border border-border/60 px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              <span>{t("search.loading")}</span>
            </div>
          ) : error ? (
            <p className="py-6 text-center text-sm text-destructive">
              {t("search.error")}
            </p>
          ) : hits.length === 0 ? (
            <div className="py-6 text-center">
              <p className="font-heading text-base font-bold">{t("search.emptyTitle")}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t("search.emptyDesc")}</p>
            </div>
          ) : (
            <div className="space-y-2">
              <ul role="listbox" className="space-y-1.5" data-testid="site-search-results">
                {hits.map((hit, idx) => {
                  const title = locale === "ar" ? hit.titleAr : hit.titleEn;
                  const desc = locale === "ar" ? hit.descriptionAr : hit.descriptionEn;
                  const badge = locale === "ar" ? hit.badgeAr : hit.badgeEn;
                  const active = idx === activeIndex;
                  return (
                    <li key={hit.id} role="option" aria-selected={active}>
                      <Link
                        href={localizePublicHref(hit.url, isEnUrl)}
                        onClick={() => {
                          saveRecentSearch(query);
                          onOpenChange(false);
                        }}
                        className={cn(
                          "flex items-center justify-between gap-3 rounded-2xl border p-3 transition-colors",
                          active
                            ? "border-brass/50 bg-brass/10"
                            : "border-border/50 bg-card/40 hover:border-brass/40",
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-heading text-sm font-bold text-foreground">
                              <HighlightedText text={title} query={query} />
                            </span>
                            {badge ? (
                              <span className="rounded-full bg-[var(--main)]/12 px-2 py-0.5 text-[11px] font-semibold text-[var(--main)]">
                                {badge}
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                            <HighlightedText text={desc} query={query} />
                          </p>
                        </div>
                        <ArrowIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>

              {data ? (
                <div className="pt-2 text-center">
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => navigateToSearchPage(query)}
                  >
                    {t("search.viewAll").replace("{count}", String(data.total))}
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
