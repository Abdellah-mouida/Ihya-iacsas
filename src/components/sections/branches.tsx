"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Search, MapPin } from "lucide-react";
import { SectionHeading } from "@/components/common/section-heading";
import type { MapBranch } from "@/components/common/morocco-map";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLocale } from "@/i18n/locale-provider";
import { MOROCCAN_PROVINCES, MOROCCAN_REGIONS, normalizeMoroccanCityValue } from "@/data/morocco";
import type { PublicBranch } from "@/lib/branches/types";
import { isEnglishPrefixedPath, localizePublicHref } from "@/lib/locale-links";
import { getPublicBranchSlug } from "@/lib/public-catalog";
import { cn } from "@/lib/utils";

function MapSkeleton() {
  return <div className="mx-auto aspect-[1000/1065] w-full max-w-[26rem] animate-pulse rounded-3xl bg-muted/40 motion-reduce:animate-none" aria-hidden="true" />;
}

const MoroccoMap = dynamic(
  () => import("@/components/common/morocco-map").then((module) => module.MoroccoMap),
  { ssr: false, loading: () => <MapSkeleton /> },
);

export function Branches({
  branches,
  embedded = false,
}: {
  branches: PublicBranch[];
  embedded?: boolean;
}) {
  const { t, locale } = useLocale();
  const pathname = usePathname();
  const isEnUrl = isEnglishPrefixedPath(pathname);
  const isAr = locale === "ar";
  const [activeId, setActiveId] = useState<string | null>(null);
  const [searchText, setSearchText] = useState("");
  const [regionId, setRegionId] = useState("all");
  const [mapReady, setMapReady] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = sectionRef.current;
    let done = false;
    const enable = () => {
      if (done) return;
      done = true;
      setMapReady(true);
    };
    const observer =
      el && typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              if (entries.some((e) => e.isIntersecting)) {
                observer?.disconnect();
                enable();
              }
            },
            { rootMargin: "350px 0px" },
          )
        : null;
    if (el && observer) observer.observe(el);
    let idleId: number | null = null;
    let timerId: number | null = null;
    if (typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(enable, { timeout: 1400 });
    } else {
      timerId = window.setTimeout(enable, 650);
    }
    return () => {
      observer?.disconnect();
      if (idleId !== null) window.cancelIdleCallback?.(idleId);
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, []);

  const regionCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const branch of branches) counts.set(branch.regionId, (counts.get(branch.regionId) ?? 0) + 1);
    return counts;
  }, [branches]);

  const visibleBranches = useMemo(() => {
    const query = normalizeMoroccanCityValue(searchText);
    return branches.filter((branch) => {
      if (regionId !== "all" && branch.regionId !== regionId) return false;
      const region = MOROCCAN_REGIONS.find((item) => item.id === branch.regionId);
      const regionName = region ? region.name[isAr ? "ar" : "en"] : branch.regionId;
      const province = branch.provinceId ? MOROCCAN_PROVINCES.find((item) => item.id === branch.provinceId) : null;
      const provinceName = province ? province.name[isAr ? "ar" : "en"] : branch.provinceId ?? "";
      const name = isAr ? branch.nameAr : branch.nameEn || branch.nameAr;
      return !query || normalizeMoroccanCityValue(`${name} ${branch.nameAr} ${branch.nameEn ?? ""} ${regionName} ${provinceName}`).includes(query);
    });
  }, [branches, isAr, regionId, searchText]);

  const mapBranches: MapBranch[] = useMemo(() => visibleBranches.map((branch) => {
    const region = MOROCCAN_REGIONS.find((item) => item.id === branch.regionId);
    return {
      ...branch,
      name: isAr ? branch.nameAr : branch.nameEn || branch.nameAr,
      regionName: region ? region.name[isAr ? "ar" : "en"] : branch.regionId,
    };
  }), [isAr, visibleBranches]);



  return (
    <section
      ref={sectionRef}
      id="branches"
      className={cn(
        "relative z-0 overflow-visible",
        embedded ? "pt-10 pb-12 sm:pt-12 sm:pb-16" : "py-24 sm:py-32",
      )}
    >
      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
        {!embedded ? (
          <SectionHeading kicker={t("branches.kicker")} title={t("branches.title")} desc={t("branches.desc")} />
        ) : null}

        {branches.length === 0 ? (
          <div className="mx-auto mt-12 max-w-xl rounded-2xl border border-dashed border-border/60 bg-card/30 p-8 text-center text-muted-foreground">
            <MapPin className="mx-auto mb-3 size-8 text-brass" />
            <p>{t("branches.empty")}</p>
          </div>
        ) : (
          <div className="mt-10 space-y-8 lg:mt-14 lg:space-y-10">
            <div className="mx-auto w-full max-w-[26rem] min-w-0">
              {mapReady ? (
                <MoroccoMap branches={mapBranches} activeId={activeId} onActivate={setActiveId} focusRegionId={regionId === "all" ? null : regionId} />
              ) : (
                <MapSkeleton />
              )}
              <p className="mt-4 flex items-center justify-center gap-2 text-center text-sm text-muted-foreground">
                <MapPin className="size-4 shrink-0 text-brass" />{t("branches.mapHint")}
              </p>
            </div>

            <div className="min-w-0 space-y-4">
              <div className="grid gap-2 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
                <div className="relative min-w-0">
                  <Select
                    value={regionId}
                    onValueChange={(value) => {
                      setRegionId(value);
                      setActiveId(null);
                    }}
                    dir={isAr ? "rtl" : "ltr"}
                  >
                    <SelectTrigger
                      aria-label={t("branches.regionFilter")}
                      data-testid="branch-region-filter"
                      className="h-10 w-full min-w-0 rounded-xl bg-card/60"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        {t("branches.allRegions")} ({branches.length})
                      </SelectItem>
                      {MOROCCAN_REGIONS.filter((region) => regionCounts.has(region.id)).map((region) => (
                        <SelectItem key={region.id} value={region.id} data-region-id={region.id}>
                          {region.name[isAr ? "ar" : "en"]} ({regionCounts.get(region.id)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <label className="relative block min-w-0">
                  <span className="sr-only">{t("branches.search")}</span>
                  <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input value={searchText} onChange={(event) => { setSearchText(event.target.value); setActiveId(null); }} placeholder={t("branches.searchPlaceholder")} className="h-10 min-w-0 rounded-xl ps-10" />
                </label>
              </div>

              {visibleBranches.length ? (
                <ul className="flex flex-wrap items-center gap-2" aria-label={t("branches.branchList")} data-testid="branches-list">
                  {visibleBranches.map((branch) => {
                    const active = activeId === branch.id;
                    const currentName = isAr ? branch.nameAr : branch.nameEn || branch.nameAr;
                    const branchHref = localizePublicHref(
                      `/branches/${getPublicBranchSlug(branch)}`,
                      isEnUrl,
                    );
                    return (
                      <li key={branch.id} data-branch-region={branch.regionId} data-testid="branch-inline-item" className="min-w-0 max-w-full inline-flex items-center gap-1">
                        <button
                          type="button"
                          onMouseEnter={() => setActiveId(branch.id)}
                          onMouseLeave={() => setActiveId(null)}
                          onFocus={() => setActiveId(branch.id)}
                          onBlur={() => setActiveId(null)}
                          onClick={() => setActiveId(active ? null : branch.id)}
                          aria-pressed={active}
                          className={cn(
                            "glass inline-flex min-h-9 max-w-full flex-wrap items-center rounded-xl border px-3 py-1.5 text-start transition-[background-color,border-color] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            active ? "glass-strong border-brass/40" : "border-border/60 hover:border-brass/30",
                          )}
                        >
                          <span data-testid="branch-chip-name" className="whitespace-nowrap font-heading text-sm font-semibold text-foreground"><bdi>{currentName}</bdi></span>
                        </button>
                        <Link
                          href={branchHref}
                          aria-label={`${t("branchesPage.openBranch")}: ${currentName}`}
                          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/50 bg-card/50 text-xs font-semibold text-muted-foreground transition-colors hover:border-brass/40 hover:text-[var(--main)]"
                        >
                          ↗
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="rounded-2xl border border-dashed border-border/60 p-6 text-center text-sm text-muted-foreground">{t("branches.noResults")}</p>
              )}

              {!embedded ? (
                <div className="pt-2">
                  <Link
                    href={localizePublicHref("/branches", isEnUrl)}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--main)] underline-offset-4 hover:underline"
                  >
                    {t("aboutPage.viewAllBranches")}
                  </Link>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
