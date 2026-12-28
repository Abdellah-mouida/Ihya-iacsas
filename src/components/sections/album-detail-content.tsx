"use client";

import { ArrowLeft, FolderHeart, Loader2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getPublicAlbumDetail } from "@/app/actions/albums";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { PhotoZoom, usePhotoZoom } from "@/components/common/photo-zoom";
import { SectionHeading } from "@/components/common/section-heading";
import { PhoneGalleryGrid, toZoomItems } from "@/components/sections/phone-gallery-grid";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/i18n/locale-provider";
import type { GalleryPhotoEntry } from "@/lib/gallery-date-groups";

export interface AlbumDetailInfo {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  descriptionAr: string | null;
  descriptionEn: string | null;
  published: boolean;
  photoCount: number;
}

export function AlbumDetailContent({
  album,
  initialPhotos,
  initialCursor,
  initialHasMore,
}: {
  album: AlbumDetailInfo;
  initialPhotos: GalleryPhotoEntry[];
  initialCursor: string | null;
  initialHasMore: boolean;
}) {
  const { t, locale } = useLocale();
  const [photos, setPhotos] = useState<GalleryPhotoEntry[]>(initialPhotos);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);

  const lockRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const {
    zoomState,
    openZoom,
    navigateZoom,
    syncZoomItems,
    closeZoom,
    onTriggerPointerDown,
  } = usePhotoZoom();

  const loadMore = useCallback(async () => {
    if (!hasMore || !cursor || lockRef.current) return;
    lockRef.current = true;
    setLoadingMore(true);
    try {
      const res = await getPublicAlbumDetail(album.slug, cursor, 60);
      if (res.success && res.photos && res.photos.length > 0) {
        setPhotos((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          const merged = [...prev];
          for (const item of res.photos) {
            if (!seen.has(item.id)) merged.push(item);
          }
          return merged;
        });
        setCursor(res.nextCursor ?? null);
        setHasMore(Boolean(res.hasMore));
      } else {
        setHasMore(false);
      }
    } finally {
      lockRef.current = false;
      setLoadingMore(false);
    }
  }, [album.slug, cursor, hasMore]);

  useEffect(() => {
    if (!hasMore) return;
    const node = sentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMore();
        }
      },
      { rootMargin: "450px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadMore]);

  const allZoomItems = useMemo(() => toZoomItems(photos, locale), [photos, locale]);

  useEffect(() => {
    syncZoomItems(allZoomItems);
  }, [allZoomItems, syncZoomItems]);

  const title = locale === "ar" ? album.nameAr : album.nameEn || album.nameAr;
  const desc =
    locale === "ar"
      ? album.descriptionAr || album.descriptionEn
      : album.descriptionEn || album.descriptionAr;

  return (
    <div className="relative isolate flex flex-1 flex-col overflow-x-clip pt-10 pb-12 sm:pt-14 sm:pb-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-4 z-[1] h-64 w-[min(92vw,48rem)] -translate-x-1/2 bg-[radial-gradient(ellipse_55%_55%_at_center,color-mix(in_oklch,var(--main)_14%,transparent)_0%,transparent_80%)]"
      />

      <div className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6">
        <Breadcrumbs
          items={[
            { label: t("breadcrumbs.gallery"), href: "/gallery" },
            { label: title },
          ]}
          className="mb-4"
        />

        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Button asChild variant="outline" size="sm" className="h-9 rounded-full px-4">
            <Link href="/gallery?view=albums" className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <ArrowLeft className="size-4 rtl:rotate-180" />
              <span>{t("gallery.albumBackToAll")}</span>
            </Link>
          </Button>
          {!album.published ? (
            <span className="rounded-full border border-border/60 bg-card/85 px-3 py-1 text-xs font-semibold text-foreground">
              {t("gallery.albumDraftBadge")}
            </span>
          ) : null}
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {t("gallery.photosCount", { count: album.photoCount })}
          </span>
        </div>

        <SectionHeading
          as="h1"
          align="start"
          kicker={t("gallery.albumsTab")}
          title={title}
          desc={desc || undefined}
          divider={false}
        />
      </div>

      {photos.length === 0 ? (
        <div
          data-testid="album-photos-empty"
          className="relative z-10 mx-auto mt-16 flex max-w-xl flex-col items-center justify-center px-6 py-12 text-center"
        >
          <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-gold/25 to-emerald/20 text-brass">
            <FolderHeart className="size-7" />
          </span>
          <h2 className="mt-4 font-heading text-xl font-semibold">
            {t("gallery.albumEmptyPhotosTitle")}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("gallery.albumEmptyPhotosDesc")}
          </p>
        </div>
      ) : (
        <section
          aria-label={title}
          data-testid="phone-gallery-root"
          className="relative z-10 mx-auto mt-6 w-full max-w-6xl flex-1 space-y-6 px-3 sm:mt-8 sm:px-6"
        >
          <PhoneGalleryGrid
            photos={photos}
            allZoomItems={allZoomItems}
            onPointerDown={onTriggerPointerDown}
            onOpenPhoto={(item, sourceEl, listOptions) =>
              openZoom(item, sourceEl, listOptions)
            }
          />

          {hasMore ? (
            <div ref={sentinelRef} className="flex justify-center pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => void loadMore()}
                disabled={loadingMore}
                className="rounded-full"
              >
                {loadingMore ? <Loader2 className="me-2 size-4 animate-spin" /> : null}
                {t("gallery.loadMore")}
              </Button>
            </div>
          ) : null}
        </section>
      )}

      <PhotoZoom
        zoomState={zoomState}
        onClose={closeZoom}
        onNavigate={navigateZoom}
        onEndReached={loadMore}
      />
    </div>
  );
}
