"use client";

import { FolderHeart, Image as ImageIcon, Loader2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getPublicGalleryPhotosByCursor } from "@/app/actions/gallery";
import { PhotoZoom, usePhotoZoom } from "@/components/common/photo-zoom";
import { SectionHeading } from "@/components/common/section-heading";
import { SmoothImage } from "@/components/common/smooth-image";
import { PhoneGalleryGrid, toZoomItems } from "@/components/sections/phone-gallery-grid";
import { Button } from "@/components/ui/button";
import { useLowPower } from "@/hooks/use-low-power";
import { useLocale } from "@/i18n/locale-provider";
import {
  groupGalleryPhotosByDate,
  toGalleryThumbUrl,
  type GalleryPhotoEntry,
} from "@/lib/gallery-date-groups";

export interface PublicAlbumSummary {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  descriptionAr: string | null;
  descriptionEn: string | null;
  published: boolean;
  sortOrder: number;
  photoCount: number;
  coverUrl: string | null;
  previewUrls: string[];
}

export function GalleryPageContent({
  initialPhotos,
  initialCursor,
  initialHasMore,
  totalPhotos,
  initialAlbums,
  initialView = "photos",
}: {
  initialPhotos: GalleryPhotoEntry[];
  initialCursor: string | null;
  initialHasMore: boolean;
  totalPhotos: number;
  initialAlbums: PublicAlbumSummary[];
  initialView?: "photos" | "albums";
}) {
  const { t, locale } = useLocale();
  const lowPower = useLowPower();
  const [view, setView] = useState<"photos" | "albums">(initialView);
  const [photos, setPhotos] = useState<GalleryPhotoEntry[]>(initialPhotos);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadMoreLockRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const {
    zoomState,
    openZoom,
    navigateZoom,
    syncZoomItems,
    closeZoom,
    onTriggerPointerDown,
  } = usePhotoZoom();

  useEffect(() => {
    const handlePopState = () => {
      const next =
        new URLSearchParams(window.location.search).get("view") === "albums"
          ? "albums"
          : "photos";
      setView(next);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const handleSwitchView = useCallback((nextView: "photos" | "albums") => {
    setView(nextView);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("view", nextView);
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }, []);

  const loadMorePhotos = useCallback(async () => {
    if (!hasMore || !cursor || loadMoreLockRef.current) return;
    loadMoreLockRef.current = true;
    setLoadingMore(true);
    try {
      const res = await getPublicGalleryPhotosByCursor(cursor, 60);
      if (res.success && res.photos.length > 0) {
        setPhotos((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          const merged = [...prev];
          for (const item of res.photos) {
            if (!seen.has(item.id)) merged.push(item);
          }
          return merged;
        });
        setCursor(res.nextCursor);
        setHasMore(res.hasMore);
      } else {
        setHasMore(false);
      }
    } finally {
      loadMoreLockRef.current = false;
      setLoadingMore(false);
    }
  }, [cursor, hasMore]);

  useEffect(() => {
    if (view !== "photos" || !hasMore) return;
    const node = sentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMorePhotos();
        }
      },
      { rootMargin: "450px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [view, hasMore, loadMorePhotos]);

  const dateGroups = useMemo(
    () =>
      groupGalleryPhotosByDate(photos, {
        locale,
        todayLabel: t("gallery.groupToday"),
        yesterdayLabel: t("gallery.groupYesterday"),
      }),
    [photos, locale, t],
  );

  // Ordered flat list matching the sticky date sections so PhotoZoom next/prev follows exact visual order
  const orderedPhotos = useMemo(
    () => dateGroups.flatMap((group) => group.items),
    [dateGroups],
  );

  const allZoomItems = useMemo(
    () => toZoomItems(orderedPhotos, locale),
    [orderedPhotos, locale],
  );

  useEffect(() => {
    syncZoomItems(allZoomItems);
  }, [allZoomItems, syncZoomItems]);

  const groupStartOffsets = useMemo(() => {
    const offsets: number[] = [];
    let running = 0;
    for (const group of dateGroups) {
      offsets.push(running);
      running += group.items.length;
    }
    return offsets;
  }, [dateGroups]);

  return (
    <div className="relative isolate flex flex-1 flex-col overflow-x-clip pt-10 pb-12 sm:pt-14 sm:pb-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-4 z-[1] h-64 w-[min(92vw,48rem)] -translate-x-1/2 bg-[radial-gradient(ellipse_55%_55%_at_center,color-mix(in_oklch,var(--main)_14%,transparent)_0%,transparent_80%)]"
      />

      <div className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading
            kicker={t("gallery.pageKicker")}
            title={t("gallery.pageTitle")}
            desc={t("gallery.pageDesc")}
            divider={false}
          />

          <div
            role="tablist"
            aria-label={t("gallery.pageTitle")}
            data-testid="gallery-view-tabs"
            className="inline-flex w-full max-w-xs self-start rounded-full border border-border/60 bg-card/80 p-1 backdrop-blur-md sm:w-auto sm:self-end"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "photos"}
              data-testid="gallery-tab-photos"
              onClick={() => handleSwitchView("photos")}
              className={`flex-1 rounded-full px-4 py-2 text-sm font-semibold transition-colors sm:flex-initial ${
                view === "photos"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t("gallery.photosTab")}
              <span className="ms-1.5 text-xs opacity-75 tabular-nums">
                ({totalPhotos})
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "albums"}
              data-testid="gallery-tab-albums"
              onClick={() => handleSwitchView("albums")}
              className={`flex-1 rounded-full px-4 py-2 text-sm font-semibold transition-colors sm:flex-initial ${
                view === "albums"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t("gallery.albumsTab")}
              <span className="ms-1.5 text-xs opacity-75 tabular-nums">
                ({initialAlbums.length})
              </span>
            </button>
          </div>
        </div>
      </div>

      {view === "photos" ? (
        orderedPhotos.length === 0 ? (
          <div
            data-testid="gallery-photos-empty"
            className="relative z-10 mx-auto mt-16 flex max-w-xl flex-col items-center justify-center px-6 py-12 text-center"
          >
            <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-gold/25 to-emerald/20 text-brass">
              <ImageIcon className="size-7" />
            </span>
            <h3 className="mt-4 font-heading text-xl font-semibold">
              {t("gallery.emptyTitle")}
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("gallery.emptyDesc")}
            </p>
          </div>
        ) : (
          <section
            aria-label={t("gallery.photosTab")}
            data-testid="phone-gallery-root"
            className="relative z-10 mx-auto mt-6 w-full max-w-6xl flex-1 space-y-8 px-3 sm:mt-8 sm:px-6"
          >
            {dateGroups.map((group, groupIdx) => (
              <div
                key={group.key}
                data-testid="gallery-date-group"
                data-group-key={group.key}
                className="space-y-3"
              >
                <div className="sticky top-[calc(var(--nav-height,4rem)+0.25rem)] z-20 -mx-1 flex items-center justify-between rounded-xl border border-border/50 bg-background/85 px-3 py-2 backdrop-blur-md">
                  <h2 className="font-heading text-sm font-semibold text-foreground sm:text-base">
                    {group.label}
                  </h2>
                  <span className="rounded-full bg-muted/80 px-2.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                    {group.items.length}
                  </span>
                </div>

                <PhoneGalleryGrid
                  photos={group.items}
                  allZoomItems={allZoomItems}
                  indexOffset={groupStartOffsets[groupIdx] ?? 0}
                  onPointerDown={onTriggerPointerDown}
                  onOpenPhoto={(item, sourceEl, listOptions) =>
                    openZoom(item, sourceEl, listOptions)
                  }
                />
              </div>
            ))}

            {hasMore ? (
              <div
                ref={sentinelRef}
                className="flex flex-col items-center justify-center gap-3 pt-4"
              >
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void loadMorePhotos()}
                  disabled={loadingMore}
                  data-testid="gallery-load-more-btn"
                  className="rounded-full"
                >
                  {loadingMore ? (
                    <Loader2 className="me-2 size-4 animate-spin" />
                  ) : null}
                  {t("gallery.loadMore")}
                </Button>
              </div>
            ) : null}
          </section>
        )
      ) : initialAlbums.length === 0 ? (
        <div
          data-testid="gallery-albums-empty"
          className="relative z-10 mx-auto mt-16 flex max-w-xl flex-col items-center justify-center px-6 py-12 text-center"
        >
          <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-gold/25 to-emerald/20 text-brass">
            <FolderHeart className="size-7" />
          </span>
          <h3 className="mt-4 font-heading text-xl font-semibold">
            {t("gallery.albumsEmptyTitle")}
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("gallery.albumsEmptyDesc")}
          </p>
        </div>
      ) : (
        <section
          aria-label={t("gallery.albumsTab")}
          data-testid="gallery-albums-section"
          className="relative z-10 mx-auto mt-6 w-full max-w-6xl flex-1 px-4 sm:mt-8 sm:px-6"
        >
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {initialAlbums.map((album) => {
              const title =
                locale === "ar"
                  ? album.nameAr
                  : album.nameEn || album.nameAr;
              const desc =
                locale === "ar"
                  ? album.descriptionAr || album.descriptionEn
                  : album.descriptionEn || album.descriptionAr;
              const coverSrc = album.coverUrl
                ? toGalleryThumbUrl(album.coverUrl, lowPower)
                : null;

              return (
                <Link
                  key={album.id}
                  href={`/gallery/albums/${encodeURIComponent(album.slug)}`}
                  data-testid={`album-card-${album.slug}`}
                  className="group relative flex flex-col rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                >
                  {/* Soft stacked-photos backing cards */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none mx-3 h-2 rounded-t-xl border border-b-0 border-border/50 bg-card/70 transition-transform duration-200 group-hover:-translate-y-0.5"
                  />
                  <div className="glass relative overflow-hidden rounded-2xl border border-border/60 bg-card/90 shadow-sm transition-transform duration-200 group-hover:-translate-y-0.5">
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted/50">
                      {coverSrc ? (
                        <SmoothImage
                          src={coverSrc}
                          alt={title}
                          fill
                          sizes="(max-width: 640px) 92vw, (max-width: 1024px) 45vw, 30vw"
                          className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center text-muted-foreground/60">
                          <FolderHeart className="size-10" />
                        </div>
                      )}

                      {!album.published ? (
                        <span className="absolute top-3 start-3 z-10 rounded-full border border-border/60 bg-card/90 px-2.5 py-0.5 text-xs font-semibold text-foreground backdrop-blur-sm">
                          {t("gallery.albumDraftBadge")}
                        </span>
                      ) : null}

                      <span className="absolute bottom-3 end-3 z-10 rounded-full border border-border/60 bg-card/85 px-2.5 py-0.5 text-xs font-semibold text-foreground backdrop-blur-sm tabular-nums">
                        {album.photoCount}
                      </span>
                    </div>

                    <div className="p-4">
                      <h3 className="font-heading text-base font-bold text-foreground line-clamp-1">
                        {title}
                      </h3>
                      {desc ? (
                        <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                          {desc}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <PhotoZoom
        zoomState={zoomState}
        onClose={closeZoom}
        onNavigate={navigateZoom}
        onEndReached={loadMorePhotos}
      />
    </div>
  );
}
