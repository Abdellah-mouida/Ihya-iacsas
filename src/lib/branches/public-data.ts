import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getPublicBranchSlug } from "@/lib/public-catalog";
import type { PublicBranch } from "@/lib/branches/types";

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
