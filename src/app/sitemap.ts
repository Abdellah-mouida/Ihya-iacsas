import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { getLocalizedPath, getSiteUrl } from "@/lib/seo";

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

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    ...buildBilingualEntries({
      siteUrl,
      basePath: "/",
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
    }),
    ...buildBilingualEntries({
      siteUrl,
      basePath: "/events",
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    }),
    ...buildBilingualEntries({
      siteUrl,
      basePath: "/gallery",
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    }),
    ...buildBilingualEntries({
      siteUrl,
      basePath: "/terms",
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.3,
    }),
    ...buildBilingualEntries({
      siteUrl,
      basePath: "/privacy",
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.3,
    }),
  ];

  try {
    const publishedAlbums = await prisma.album.findMany({
      where: { published: true },
      select: { slug: true, updatedAt: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      take: 500,
    });

    const albumEntries: MetadataRoute.Sitemap = publishedAlbums.flatMap((album) =>
      buildBilingualEntries({
        siteUrl,
        basePath: `/gallery/albums/${encodeURIComponent(album.slug)}`,
        lastModified: album.updatedAt,
        changeFrequency: "weekly",
        priority: 0.7,
      }),
    );

    return [...staticEntries, ...albumEntries];
  } catch {
    return staticEntries;
  }
}
