export interface GalleryPhotoEntry {
  id: string;
  imageUrl: string;
  imageWidth: number | null;
  imageHeight: number | null;
  titleAr?: string | null;
  titleEn?: string | null;
  captionAr: string | null;
  captionEn: string | null;
  altAr?: string | null;
  altEn?: string | null;
  category?: string | null;
  sortOrder?: number;
  published?: boolean;
  branchId?: string | null;
  createdAt: string;
  position?: number;
}

export interface GalleryDateGroup {
  key: string;
  label: string;
  items: GalleryPhotoEntry[];
}

export function toGalleryThumbUrl(src: string, lowPower: boolean): string {
  const maxWidth = lowPower ? 360 : 480;
  if (src.startsWith("https://res.cloudinary.com/") && src.includes("/image/upload/")) {
    const [, after] = src.split("/image/upload/");
    if (after && !after.startsWith("w_") && !after.includes(",w_") && !after.includes(",c_")) {
      return src.replace(
        "/image/upload/",
        `/image/upload/f_auto,q_auto,c_fill,g_auto,w_${maxWidth},h_${maxWidth}/`,
      );
    }
  }
  return src;
}

function toUtcDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatPhotoDateLabel(createdAt: string, locale: string): string {
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-MA" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(parsed);
}

/**
 * Group newest-first photos into phone-style sticky date sections:
 * - Today / Yesterday
 * - Weekday name within last 6 days
 * - Full localized date for current / last ~30 days
 * - Month + Year header for older photos
 */
export function groupGalleryPhotosByDate(
  photos: GalleryPhotoEntry[],
  options: {
    locale: string;
    todayLabel: string;
    yesterdayLabel: string;
    now?: Date;
  },
): GalleryDateGroup[] {
  const { locale, todayLabel, yesterdayLabel, now = new Date() } = options;
  const intlLocale = locale === "ar" ? "ar-MA" : "en-US";
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneDayMs = 24 * 60 * 60 * 1000;

  const weekdayFmt = new Intl.DateTimeFormat(intlLocale, { weekday: "long" });
  const fullDateFmt = new Intl.DateTimeFormat(intlLocale, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const monthFmt = new Intl.DateTimeFormat(intlLocale, {
    year: "numeric",
    month: "long",
  });

  const groups: GalleryDateGroup[] = [];
  const indexByKey = new Map<string, number>();

  for (const photo of photos) {
    const d = new Date(photo.createdAt);
    if (Number.isNaN(d.getTime())) continue;

    const photoDayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((todayStart - photoDayStart) / oneDayMs);

    let key: string;
    let label: string;

    if (diffDays <= 0) {
      key = `day:${toUtcDayKey(d)}`;
      label = todayLabel;
    } else if (diffDays === 1) {
      key = `day:${toUtcDayKey(d)}`;
      label = yesterdayLabel;
    } else if (diffDays <= 6) {
      key = `day:${toUtcDayKey(d)}`;
      label = weekdayFmt.format(d);
    } else if (diffDays <= 30) {
      key = `day:${toUtcDayKey(d)}`;
      label = fullDateFmt.format(d);
    } else {
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      key = `month:${ym}`;
      label = monthFmt.format(d);
    }

    const existingIdx = indexByKey.get(key);
    if (existingIdx !== undefined) {
      groups[existingIdx].items.push(photo);
    } else {
      indexByKey.set(key, groups.length);
      groups.push({ key, label, items: [photo] });
    }
  }

  return groups;
}
