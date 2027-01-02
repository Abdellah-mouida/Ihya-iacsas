import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import {
  getBranchPublishedPhotoCounts,
  getPublicBranchesWithSlugs,
} from "@/lib/branches/public-data";
import { doesEventMatchBranch, getActivityCatalog } from "@/lib/public-catalog";
import { getCachedPublicEventsSummary } from "@/lib/public-home-data";
import {
  PUBLIC_INDEXABLE_BASE_PATHS,
  getLocalizedPath,
  getSiteUrl,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

function buildBilingualEntries({
  siteUrl,
  basePath,
  lastModified,
  changeFrequency,
  priority,
}: {
  siteUrl: string;
  basePath: string;
  lastModified: Date;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}): MetadataRoute.Sitemap {
  const arPath = getLocalizedPath(basePath, "ar");
  const enPath = getLocalizedPath(basePath, "en");
  const arUrl = `${siteUrl}${arPath === "/" ? "" : arPath}` || siteUrl;
  const enUrl = `${siteUrl}${enPath}`;
  const alternates = {
    languages: {
      ar: arUrl,
      en: enUrl,
      "x-default": arUrl,
    },
  };

  return [
    {
      url: arUrl,
      lastModified,
      changeFrequency,
      priority,
      alternates,
    },
    {
      url: enUrl,
      lastModified,
      changeFrequency,
      priority: Number(Math.max(0.1, priority - 0.05).toFixed(2)),
      alternates,
    },
  ];
}

const STATIC_META: Record<
  (typeof PUBLIC_INDEXABLE_BASE_PATHS)[number],
  { changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"]; priority: number }
> = {
  "/": { changeFrequency: "weekly", priority: 1.0 },
  "/about": { changeFrequency: "monthly", priority: 0.85 },
  "/activities": { changeFrequency: "monthly", priority: 0.85 },
  "/events": { changeFrequency: "daily", priority: 0.9 },
  "/gallery": { changeFrequency: "weekly", priority: 0.8 },
  "/branches": { changeFrequency: "weekly", priority: 0.85 },
  "/contact": { changeFrequency: "monthly", priority: 0.7 },
  "/terms": { changeFrequency: "monthly", priority: 0.3 },
  "/privacy": { changeFrequency: "monthly", priority: 0.3 },
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = PUBLIC_INDEXABLE_BASE_PATHS.flatMap(
    (basePath) => {
      const meta = STATIC_META[basePath];
      return buildBilingualEntries({
        siteUrl,
        basePath,
        lastModified: now,
        changeFrequency: meta.changeFrequency,
        priority: meta.priority,
      });
    },
  );

  const activityEntries: MetadataRoute.Sitemap = getActivityCatalog().flatMap(
    (activity) =>
      buildBilingualEntries({
        siteUrl,
        basePath: `/activities/${activity.slug}`,
        lastModified: now,
        changeFrequency: "monthly",
        priority: 0.75,
      }),
  );

  try {
    const [publishedAlbums, events, branches, allEvents, branchPhotoCounts] = await Promise.all([
      prisma.album.findMany({
        where: { published: true },
        select: { slug: true, updatedAt: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
        take: 500,
      }),
      prisma.event.findMany({
        select: { id: true, slug: true, updatedAt: true },
        orderBy: { date: "desc" },
        take: 500,
      }),
      getPublicBranchesWithSlugs(),
      getCachedPublicEventsSummary().catch(() => []),
      getBranchPublishedPhotoCounts().catch(() => new Map<string, number>()),
    ]);

    const albumEntries: MetadataRoute.Sitemap = publishedAlbums.flatMap((album) =>
      buildBilingualEntries({
        siteUrl,
        basePath: `/gallery/albums/${encodeURIComponent(album.slug)}`,
        lastModified: album.updatedAt,
        changeFrequency: "weekly",
        priority: 0.7,
      }),
    );

    const eventEntries: MetadataRoute.Sitemap = events.flatMap((ev) =>
      buildBilingualEntries({
        siteUrl,
        basePath: `/events/${encodeURIComponent(ev.slug || ev.id)}`,
        lastModified: ev.updatedAt,
        changeFrequency: "weekly",
        priority: 0.8,
      }),
    );

    const branchEntries: MetadataRoute.Sitemap = branches
      .filter((branch) => {
        const hasEvents = allEvents.some((ev) => doesEventMatchBranch(ev.location, branch));
        const hasPhotos = (branchPhotoCounts.get(branch.id) ?? 0) > 0;
        return hasEvents || hasPhotos;
      })
      .flatMap((branch) => {
        const encodedSlug = encodeURIComponent(branch.slug);
        const hasPhotos = (branchPhotoCounts.get(branch.id) ?? 0) > 0;
        return [
          ...buildBilingualEntries({
            siteUrl,
            basePath: `/branches/${encodedSlug}`,
            lastModified: now,
            changeFrequency: "monthly",
            priority: 0.75,
          }),
          ...(hasPhotos
            ? buildBilingualEntries({
                siteUrl,
                basePath: `/branches/${encodedSlug}/gallery`,
                lastModified: now,
                changeFrequency: "weekly",
                priority: 0.7,
              })
            : []),
        ];
      });

    return [
      ...staticEntries,
      ...activityEntries,
      ...eventEntries,
      ...branchEntries,
      ...albumEntries,
    ];
  } catch {
    return [...staticEntries, ...activityEntries];
  }
}
