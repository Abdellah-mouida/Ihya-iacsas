export const BRANCH_GALLERY_PREVIEW_LIMIT = 6;

export interface BranchGalleryCategoryMeta {
  id: string;
  labelAr: string;
  labelEn: string;
}

export const BRANCH_GALLERY_CATEGORIES: readonly BranchGalleryCategoryMeta[] = [
  {
    id: "community-and-values",
    labelAr: "المجتمع والقيم",
    labelEn: "Community & Values",
  },
  {
    id: "sports-and-activities",
    labelAr: "الرياضة والأنشطة",
    labelEn: "Sports & Activities",
  },
  {
    id: "community-life",
    labelAr: "الحياة الجماعية",
    labelEn: "Community Life",
  },
  {
    id: "community-and-belonging",
    labelAr: "المجتمع والانتماء",
    labelEn: "Community & Belonging",
  },
  {
    id: "community-and-hospitality",
    labelAr: "المجتمع والضيافة",
    labelEn: "Community & Hospitality",
  },
  {
    id: "general",
    labelAr: "لحظات عامة",
    labelEn: "General Moments",
  },
] as const;

export function getBranchGalleryCategoryLabel(
  category: string | null | undefined,
  locale: string,
): string | null {
  const clean = category?.trim().toLowerCase();
  if (!clean) return null;
  const found = BRANCH_GALLERY_CATEGORIES.find((item) => item.id === clean);
  if (found) {
    return locale === "ar" ? found.labelAr : found.labelEn;
  }
  return clean
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
