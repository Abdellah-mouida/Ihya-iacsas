import { unstable_cache } from "next/cache";
import { resolveImageUrl } from "@/lib/content";
import { prisma } from "@/lib/prisma";
import { PUBLIC_GALLERY_CACHE_TAG } from "@/lib/public-home-data";
import { getPublicBranchSlug } from "@/lib/public-catalog";
import type { PublicBranch } from "@/lib/branches/types";
import type { GalleryPhotoItem } from "@/lib/services/albums";

export const PUBLIC_BRANCHES_CACHE_TAG = "public-home-branches";

/** Only active, public branch data is shared-cached; there is no session input. */
export const getPublicBranches = unstable_cache(
  async () =>
    prisma.branch.findMany({
      where: { active: true },
      orderBy: [{ sortOrder: "asc" }, { nameAr: "asc" }],
      select: {
        id: true,
        kind: true,
        geoId: true,
        nameAr: true,
        nameEn: true,
        regionId: true,
        provinceId: true,
        latitude: true,
        longitude: true,
      },
    }),
  ["public-home-branches-v1"],
  { revalidate: 3600, tags: [PUBLIC_BRANCHES_CACHE_TAG] },
);

export type PublicBranchWithSlug = PublicBranch & { slug: string };

export async function getPublicBranchesWithSlugs(): Promise<PublicBranchWithSlug[]> {
  const branches = await getPublicBranches();
  const seen = new Map<string, number>();
  return branches.map((branch) => {
    const base = getPublicBranchSlug(branch);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    const slug = count === 0 ? base : `${base}-${count + 1}`;
    return { ...branch, slug };
  });
}

export async function getPublicBranchBySlug(
  rawSlug: string,
): Promise<PublicBranchWithSlug | null> {
  const clean = rawSlug.trim().toLowerCase();
  if (!clean) return null;
  const branches = await getPublicBranchesWithSlugs();
  return (
    branches.find(
      (b) => b.slug.toLowerCase() === clean || b.id.toLowerCase() === clean,
    ) ?? null
  );
}

export async function fetchPublicBranchGalleryPhotos(
  branchId: string,
  options?: { limit?: number },
): Promise<{ photos: GalleryPhotoItem[]; total: number }> {
  const limit = Number.isFinite(options?.limit)
    ? Math.min(100, Math.max(1, Math.trunc(options!.limit!)))
    : 60;

  const where = { branchId, published: true };
  const [rows, total] = await Promise.all([
    prisma.galleryPhoto.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }, { id: "desc" }],
      take: limit,
      select: {
        id: true,
        imageUrl: true,
        imageWidth: true,
        imageHeight: true,
        titleAr: true,
        titleEn: true,
        captionAr: true,
        captionEn: true,
        altAr: true,
        altEn: true,
        category: true,
        sortOrder: true,
        published: true,
        branchId: true,
        createdAt: true,
      },
    }),
    prisma.galleryPhoto.count({ where }),
  ]);

  return {
    photos: rows.map((photo) => ({
      id: photo.id,
      imageUrl: resolveImageUrl(photo.imageUrl) ?? photo.imageUrl,
      imageWidth: photo.imageWidth,
      imageHeight: photo.imageHeight,
      titleAr: photo.titleAr,
      titleEn: photo.titleEn,
      captionAr: photo.captionAr,
      captionEn: photo.captionEn,
      altAr: photo.altAr,
      altEn: photo.altEn,
      category: photo.category,
      sortOrder: photo.sortOrder,
      published: photo.published,
      branchId: photo.branchId,
      createdAt: photo.createdAt.toISOString(),
    })),
    total,
  };
}

export const getPublicBranchGalleryPhotos = unstable_cache(
  fetchPublicBranchGalleryPhotos,
  ["public-branch-gallery-photos-v1"],
  { revalidate: 300, tags: [PUBLIC_GALLERY_CACHE_TAG, PUBLIC_BRANCHES_CACHE_TAG] },
);

const getCachedBranchPublishedPhotoCounts = unstable_cache(
  async (): Promise<Array<[string, number]>> => {
    const grouped = await prisma.galleryPhoto.groupBy({
      by: ["branchId"],
      where: {
        branchId: { not: null },
        published: true,
      },
      _count: { _all: true },
    });
    const counts: Array<[string, number]> = [];
    for (const row of grouped) {
      if (row.branchId) {
        counts.push([row.branchId, row._count._all]);
      }
    }
    return counts;
  },
  ["public-branch-photo-counts-v1"],
  { revalidate: 300, tags: [PUBLIC_GALLERY_CACHE_TAG, PUBLIC_BRANCHES_CACHE_TAG] },
);

export async function getBranchPublishedPhotoCounts(): Promise<Map<string, number>> {
  return new Map(await getCachedBranchPublishedPhotoCounts());
}
