"use client";

import { useMemo } from "react";
import { SmoothImage } from "@/components/common/smooth-image";
import { type PhotoZoomItem } from "@/components/common/photo-zoom";
import { useLowPower } from "@/hooks/use-low-power";
import { useLocale } from "@/i18n/locale-provider";
import {
  formatPhotoDateLabel,
  toGalleryThumbUrl,
  type GalleryPhotoEntry,
} from "@/lib/gallery-date-groups";

export function toZoomItems(
  photos: GalleryPhotoEntry[],
  locale: string,
): PhotoZoomItem[] {
  return photos.map((photo) => {
    const title =
      locale === "ar"
        ? photo.titleAr || photo.titleEn
        : photo.titleEn || photo.titleAr;
    const desc =
      locale === "ar"
        ? photo.captionAr || photo.captionEn
        : photo.captionEn || photo.captionAr;
    const alt =
      (locale === "ar"
        ? photo.altAr || photo.altEn || desc || title
        : photo.altEn || photo.altAr || desc || title) ||
      (locale === "ar" ? "صورة من إحياء" : "Ihyaa moment");
    const caption =
      title && desc && title !== desc ? `${title} — ${desc}` : desc || title || undefined;

    return {
      id: photo.id,
      src: photo.imageUrl,
      alt,
      caption,
      date: formatPhotoDateLabel(photo.createdAt, locale) || undefined,
      width: photo.imageWidth,
      height: photo.imageHeight,
    };
  });
}

export function PhoneGalleryGrid({
  photos,
  allZoomItems,
  indexOffset = 0,
  onOpenPhoto,
  onPointerDown,
}: {
  photos: GalleryPhotoEntry[];
  allZoomItems?: PhotoZoomItem[];
  indexOffset?: number;
  onOpenPhoto: (
    item: PhotoZoomItem,
    sourceEl: HTMLElement,
    listOptions: { items: PhotoZoomItem[]; index: number },
  ) => void;
  onPointerDown?: React.PointerEventHandler<HTMLElement>;
}) {
  const { locale, t } = useLocale();
  const lowPower = useLowPower();

  const localZoomItems = useMemo(() => toZoomItems(photos, locale), [photos, locale]);
  const zoomList = allZoomItems ?? localZoomItems;

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] sm:gap-3">
      {photos.map((photo, idx) => {
        const globalIdx = indexOffset + idx;
        const zoomItem = zoomList[globalIdx] ?? localZoomItems[idx];
        const thumbSrc = toGalleryThumbUrl(photo.imageUrl, lowPower);

        return (
          <button
            key={photo.id}
            type="button"
            data-gallery-card="true"
            data-testid={`gallery-photo-tile-${photo.id}`}
            aria-label={zoomItem.caption || t("gallery.view")}
            onPointerDown={onPointerDown}
            onClick={(e) =>
              onOpenPhoto(zoomItem, e.currentTarget, {
                items: zoomList,
                index: globalIdx,
              })
            }
            style={{
              contentVisibility: "auto",
              containIntrinsicSize: "240px 240px",
            }}
            className="group relative aspect-square w-full max-w-[300px] overflow-hidden rounded-lg border border-border/40 bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:rounded-xl"
          >
            <SmoothImage
              src={thumbSrc}
              alt={zoomItem.alt || t("gallery.view")}
              fill
              sizes="(max-width: 639px) 50vw, 300px"
              className="object-cover transition-transform duration-200 will-change-transform group-hover:scale-[1.03] group-active:scale-[0.98]"
            />
          </button>
        );
      })}
    </div>
  );
}
