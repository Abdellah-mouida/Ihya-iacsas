"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Images, Loader2 } from "lucide-react";

import { getPublicGalleryPhotosByCursor } from "@/app/actions/gallery";
import { PhotoZoom, usePhotoZoom } from "@/components/common/photo-zoom";
import { SmoothImage } from "@/components/common/smooth-image";
import { toZoomItems } from "@/components/sections/phone-gallery-grid";
import { Button } from "@/components/ui/button";
import { useLowPower } from "@/hooks/use-low-power";
import { useLocale } from "@/i18n/locale-provider";
import { getBranchGalleryCategoryLabel } from "@/lib/branch-gallery";
import { toGalleryThumbUrl, type GalleryPhotoEntry } from "@/lib/gallery-date-groups";
import { cn } from "@/lib/utils";

function BranchPhotoCard({
  photo,
  index,
  locale,
  lowPower,
  fallbackAlt,
  onOpen,
  onPointerDown,
}: {
  photo: GalleryPhotoEntry;
  index: number;
  locale: string;
  lowPower: boolean;
  fallbackAlt: string;
  onOpen: (sourceEl: HTMLElement, index: number) => void;
  onPointerDown: React.PointerEventHandler<HTMLElement>;
}) {
  const title =
    locale === "ar"
      ? photo.titleAr || photo.titleEn
      : photo.titleEn || photo.titleAr;
  const description =
    locale === "ar"
      ? photo.captionAr || photo.captionEn
      : photo.captionEn || photo.captionAr;
  const alt =
    (locale === "ar"
      ? photo.altAr || photo.altEn || description || title
      : photo.altEn || photo.altAr || description || title) || fallbackAlt;
  const categoryLabel = getBranchGalleryCategoryLabel(photo.category, locale);
  const thumbSrc = toGalleryThumbUrl(photo.imageUrl, lowPower);

  return (
    <article
      data-testid={`branch-gallery-card-${photo.id}`}
      className="glass group flex flex-col overflow-hidden rounded-2xl border border-border/60 shadow-layered transition-colors hover:border-brass/40"
    >
      <button
        type="button"
        onPointerDown={onPointerDown}
        onClick={(e) => onOpen(e.currentTarget, index)}
        aria-label={title || description || fallbackAlt}
        className="relative aspect-square w-full overflow-hidden bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <SmoothImage
          src={thumbSrc}
          alt={alt}
          fill
          loading="lazy"
          width={photo.imageWidth}
          height={photo.imageHeight}
          sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw"
          className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {categoryLabel ? (
          <span className="pointer-events-none absolute start-3 top-3 z-10 rounded-full border border-border/60 bg-background/85 px-2.5 py-0.5 text-[11px] font-semibold text-foreground backdrop-blur-md">
            {categoryLabel}
          </span>
        ) : null}
      </button>

      <div className="flex flex-1 flex-col gap-1.5 p-4">
        {title ? (
          <h3 className="font-heading text-sm font-bold leading-snug text-foreground">
            {title}
          </h3>
        ) : null}
        {description ? (
          <p className="text-xs leading-relaxed text-muted-foreground line-clamp-3">
            {description}
          </p>
        ) : null}
      </div>
    </article>
  );
}

export function BranchGallerySection({
  branchName,
  branchGalleryHref,
  initialPhotos,
  totalCount,
}: {
  branchName: string;
  branchGalleryHref: string;
  initialPhotos: GalleryPhotoEntry[];
  totalCount: number;
}) {
  const { locale, t } = useLocale();
  const lowPower = useLowPower();
  const ArrowIcon = locale === "ar" ? ArrowLeft : ArrowRight;
  const {
    zoomState,
    openZoom,
    navigateZoom,
    syncZoomItems,
    closeZoom,
    onTriggerPointerDown,
  } = usePhotoZoom();

  const zoomItems = useMemo(
    () => toZoomItems(initialPhotos, locale),
    [initialPhotos, locale],
  );

  useEffect(() => {
    syncZoomItems(zoomItems);
  }, [zoomItems, syncZoomItems]);

  const countLabel = t("gallery.photosCount").replace(
    "{count}",
    new Intl.NumberFormat(locale === "ar" ? "ar-MA" : "en-US").format(totalCount),
  );
  const hasMoreThanPreview = totalCount > initialPhotos.length;

  return (
    <section
      aria-labelledby="branch-gallery-heading"
      data-testid="branch-gallery-section"
      className="glass mt-10 rounded-3xl border border-border/60 p-6 sm:p-8"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="branch-gallery-heading"
              className="flex items-center gap-2 font-heading text-xl font-bold sm:text-2xl"
            >
              <Images className="size-5 shrink-0 text-[var(--main)]" aria-hidden />
              <span>
                {t("branchesPage.galleryHeading").replace("{name}", branchName)}
              </span>
            </h2>
            {totalCount > 0 ? (
              <span className="rounded-full border border-border/60 bg-card/60 px-2.5 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
                {countLabel}
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {t("branchesPage.galleryLead").replace("{name}", branchName)}
          </p>
        </div>

        {totalCount > 0 ? (
          <Button
            asChild
            variant={hasMoreThanPreview ? "default" : "outline"}
            size="sm"
            className={cn(
              "h-9 shrink-0 rounded-full px-4 text-xs font-semibold",
              hasMoreThanPreview && "bg-brass-gradient text-night hover:opacity-95",
            )}
          >
            <Link href={branchGalleryHref} data-testid="branch-gallery-view-all">
              <span>{t("branchesPage.viewBranchGallery")}</span>
              <ArrowIcon className="ms-1.5 size-3.5" aria-hidden />
            </Link>
          </Button>
        ) : null}
      </div>

      {initialPhotos.length === 0 ? (
        <div
          data-testid="branch-gallery-empty"
          className="mt-6 rounded-2xl border border-dashed border-border/60 bg-card/30 p-8 text-center"
        >
          <Images className="mx-auto mb-3 size-8 text-muted-foreground/60" aria-hidden />
          <p className="text-sm font-medium text-muted-foreground">
            {t("branchesPage.noPhotosInBranch")}
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {initialPhotos.map((photo, index) => (
            <BranchPhotoCard
              key={photo.id}
              photo={photo}
              index={index}
              locale={locale}
              lowPower={lowPower}
              fallbackAlt={t("gallery.view")}
              onPointerDown={onTriggerPointerDown}
              onOpen={(el, idx) => {
                const item = zoomItems[idx];
                if (!item) return;
                openZoom(item, el, { items: zoomItems, index: idx });
              }}
            />
          ))}
        </div>
      )}

      <PhotoZoom
        zoomState={zoomState}
        onNavigate={navigateZoom}
        onClose={closeZoom}
      />
    </section>
  );
}

export function BranchFullGalleryClient({
  branchId,
  branchName,
  initialPhotos,
  initialCursor,
  initialHasMore,
  totalCount,
}: {
  branchId: string;
  branchName: string;
  initialPhotos: GalleryPhotoEntry[];
  initialCursor: string | null;
  initialHasMore: boolean;
  totalCount: number;
}) {
  const { locale, t } = useLocale();
  const lowPower = useLowPower();
  const [photos, setPhotos] = useState<GalleryPhotoEntry[]>(initialPhotos);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  const {
    zoomState,
    openZoom,
    navigateZoom,
    syncZoomItems,
    closeZoom,
    onTriggerPointerDown,
  } = usePhotoZoom();

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of photos) {
      if (p.category?.trim()) set.add(p.category.trim().toLowerCase());
    }
    return Array.from(set);
  }, [photos]);

  const filteredPhotos = useMemo(() => {
    if (selectedCategory === "all") return photos;
    return photos.filter(
      (p) => (p.category?.trim().toLowerCase() || "") === selectedCategory,
    );
  }, [photos, selectedCategory]);

  const zoomItems = useMemo(
    () => toZoomItems(filteredPhotos, locale),
    [filteredPhotos, locale],
  );

  useEffect(() => {
    syncZoomItems(zoomItems);
  }, [zoomItems, syncZoomItems]);

  const handleLoadMore = async () => {
    if (!hasMore || !cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await getPublicGalleryPhotosByCursor(cursor, 60, branchId);
      if (res.success && res.photos.length > 0) {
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
      setLoadingMore(false);
    }
  };

  return (
    <div className="mt-8 space-y-6">
      {categories.length > 1 ? (
        <div
          role="tablist"
          aria-label={t("branchesPage.galleryHeading").replace("{name}", branchName)}
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === "all"}
            onClick={() => setSelectedCategory("all")}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
              selectedCategory === "all"
                ? "border-brass/60 bg-brass/15 text-foreground"
                : "border-border/60 bg-card/60 text-muted-foreground hover:text-foreground",
            )}
          >
            {t("search.categories.all")} ({totalCount})
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat}
              onClick={() => setSelectedCategory(cat)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                selectedCategory === cat
                  ? "border-brass/60 bg-brass/15 text-foreground"
                  : "border-border/60 bg-card/60 text-muted-foreground hover:text-foreground",
              )}
            >
              {getBranchGalleryCategoryLabel(cat, locale)}
            </button>
          ))}
        </div>
      ) : null}

      {filteredPhotos.length === 0 ? (
        <div
          data-testid="branch-gallery-empty"
          className="glass rounded-3xl border border-dashed border-border/60 p-12 text-center"
        >
          <Images className="mx-auto mb-3 size-10 text-muted-foreground/60" aria-hidden />
          <h2 className="font-heading text-lg font-bold text-foreground">
            {t("gallery.emptyTitle")}
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {t("branchesPage.noPhotosInBranch")}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredPhotos.map((photo, index) => (
            <BranchPhotoCard
              key={photo.id}
              photo={photo}
              index={index}
              locale={locale}
              lowPower={lowPower}
              fallbackAlt={t("gallery.view")}
              onPointerDown={onTriggerPointerDown}
              onOpen={(el, idx) => {
                const item = zoomItems[idx];
                if (!item) return;
                openZoom(item, el, { items: zoomItems, index: idx });
              }}
            />
          ))}
        </div>
      )}

      {hasMore ? (
        <div className="flex justify-center pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleLoadMore()}
            disabled={loadingMore}
            className="rounded-full px-6"
          >
            {loadingMore ? (
              <Loader2 className="me-2 size-4 animate-spin" />
            ) : null}
            <span>{loadingMore ? t("gallery.loadingMore") : t("gallery.loadMore")}</span>
          </Button>
        </div>
      ) : null}

      <PhotoZoom
        zoomState={zoomState}
        onNavigate={navigateZoom}
        onClose={closeZoom}
        onEndReached={handleLoadMore}
      />
    </div>
  );
}
