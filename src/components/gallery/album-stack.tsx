"use client";

import { FolderHeart } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { SmoothImage } from "@/components/common/smooth-image";
import { useLowPower } from "@/hooks/use-low-power";
import { useLocale } from "@/i18n/locale-provider";
import { toGalleryThumbUrl } from "@/lib/gallery-date-groups";
import { isEnglishPrefixedPath, localizePublicHref } from "@/lib/locale-links";
import { cn } from "@/lib/utils";
import styles from "./album-stack.module.css";

export interface AlbumStackPhoto {
  id: string;
  imageUrl: string;
  imageWidth?: number | null;
  imageHeight?: number | null;
}

export interface AlbumStackItem {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  descriptionAr?: string | null;
  descriptionEn?: string | null;
  published: boolean;
  photoCount: number;
  coverUrl: string | null;
  coverWidth?: number | null;
  coverHeight?: number | null;
  previewUrls?: string[];
  previewPhotos?: AlbumStackPhoto[];
}

const DEPTH_CLASS = {
  1: styles.depth1,
  2: styles.depth2,
  3: styles.depth3,
} as const;

export function AlbumStack({
  album,
  showDescription = false,
  showStatusBadge = false,
  showSlug = false,
  testId,
  className,
}: {
  album: AlbumStackItem;
  showDescription?: boolean;
  showStatusBadge?: boolean;
  showSlug?: boolean;
  testId?: string;
  className?: string;
}) {
  const { locale, t } = useLocale();
  const pathname = usePathname();
  const isEnUrl = isEnglishPrefixedPath(pathname);
  const lowPower = useLowPower();

  const title = locale === "ar" ? album.nameAr : album.nameEn || album.nameAr;
  const desc =
    locale === "ar"
      ? album.descriptionAr || album.descriptionEn
      : album.descriptionEn || album.descriptionAr;

  const normalizedPhotos: AlbumStackPhoto[] = (() => {
    if (album.previewPhotos && album.previewPhotos.length > 0) {
      return album.previewPhotos;
    }
    const items: AlbumStackPhoto[] = [];
    if (album.coverUrl) {
      items.push({
        id: `${album.id}-cover`,
        imageUrl: album.coverUrl,
        imageWidth: album.coverWidth ?? null,
        imageHeight: album.coverHeight ?? null,
      });
    }
    for (const url of album.previewUrls ?? []) {
      if (url && !items.some((item) => item.imageUrl === url)) {
        items.push({
          id: `${album.id}-prev-${items.length}`,
          imageUrl: url,
          imageWidth: null,
          imageHeight: null,
        });
      }
    }
    return items;
  })();

  const cover = normalizedPhotos[0] ?? null;
  const maxBackLayers = lowPower ? 2 : 3;
  const backPhotos = normalizedPhotos.slice(1, 1 + maxBackLayers);
  const placeholderDepths = !cover ? (lowPower ? [2, 1] : [2, 1]) : [];

  return (
    <Link
      href={localizePublicHref(`/gallery/albums/${encodeURIComponent(album.slug)}`, isEnUrl)}
      data-testid={testId ?? `album-card-${album.slug}`}
      data-low-power={lowPower ? "true" : "false"}
      className={cn(
        styles.cardLink,
        "group relative flex flex-col rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring",
        className,
      )}
    >
      <div
        data-testid={`album-stack-stage-${album.slug}`}
        className={cn(styles.stage, "relative aspect-[4/3] w-full pt-6 pe-6")}
      >
        <div className="relative h-full w-full">
          {cover ? (
            <>
              {[...backPhotos].reverse().map((photo, reverseIdx) => {
                const depth = (backPhotos.length - reverseIdx) as 1 | 2 | 3;
                return (
                  <div
                    key={photo.id}
                    aria-hidden="true"
                    data-stack-layer="back"
                    data-stack-depth={depth}
                    className={cn(styles.cardSurface, styles.backCard, DEPTH_CLASS[depth])}
                  >
                    <SmoothImage
                      src={toGalleryThumbUrl(photo.imageUrl, lowPower)}
                      alt=""
                      width={photo.imageWidth}
                      height={photo.imageHeight}
                      fill
                      sizes="(max-width: 639px) 88vw, (max-width: 1023px) 44vw, 340px"
                      className="object-cover"
                    />
                  </div>
                );
              })}

              <div
                data-stack-layer="cover"
                data-stack-depth={0}
                className={cn(styles.cardSurface, styles.frontCard)}
              >
                <SmoothImage
                  src={toGalleryThumbUrl(cover.imageUrl, lowPower)}
                  alt={title}
                  width={cover.imageWidth}
                  height={cover.imageHeight}
                  fill
                  sizes="(max-width: 639px) 88vw, (max-width: 1023px) 44vw, 340px"
                  className="object-cover"
                />
                {!album.published || showStatusBadge ? (
                  <span className="absolute top-2.5 start-2.5 z-10 rounded-full border border-border/60 bg-card/90 px-2.5 py-0.5 text-xs font-semibold text-foreground backdrop-blur-sm">
                    {album.published
                      ? locale === "ar"
                        ? "منشور"
                        : "Published"
                      : t("gallery.albumDraftBadge")}
                  </span>
                ) : null}
              </div>
            </>
          ) : (
            <>
              {placeholderDepths.map((depth) => (
                <div
                  key={`placeholder-${depth}`}
                  aria-hidden="true"
                  data-stack-layer="back"
                  data-stack-depth={depth}
                  className={cn(
                    styles.cardSurface,
                    styles.backCard,
                    "bg-muted/65",
                    DEPTH_CLASS[depth as 1 | 2],
                  )}
                />
              ))}
              <div
                data-stack-layer="cover"
                data-stack-depth={0}
                className={cn(
                  styles.cardSurface,
                  styles.frontCard,
                  "grid place-items-center bg-muted/50 text-muted-foreground/60",
                )}
              >
                <FolderHeart className="size-10" />
                {!album.published || showStatusBadge ? (
                  <span className="absolute top-2.5 start-2.5 z-10 rounded-full border border-border/60 bg-card/90 px-2.5 py-0.5 text-xs font-semibold text-foreground backdrop-blur-sm">
                    {album.published
                      ? locale === "ar"
                        ? "منشور"
                        : "Published"
                      : t("gallery.albumDraftBadge")}
                  </span>
                ) : null}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="pt-3 px-1">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-heading text-base font-bold text-foreground line-clamp-1">
            {title}
          </h3>
          <span
            data-testid={`album-card-count-${album.slug}`}
            className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums"
          >
            {t("gallery.photosCount", { count: album.photoCount })}
          </span>
        </div>
        {showSlug ? (
          <p className="mt-0.5 text-xs text-muted-foreground">/{album.slug}</p>
        ) : null}
        {showDescription && desc ? (
          <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{desc}</p>
        ) : null}
      </div>
    </Link>
  );
}
