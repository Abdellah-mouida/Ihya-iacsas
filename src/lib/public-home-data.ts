import { unstable_cache } from "next/cache";

import { resolveImageUrl } from "@/lib/content";
import { isEventEnded } from "@/lib/event-time";
import { prisma } from "@/lib/prisma";

export const PUBLIC_EVENTS_CACHE_TAG = "public-events";
export const PUBLIC_CAROUSEL_CACHE_TAG = "public-carousel";
export const PUBLIC_GALLERY_CACHE_TAG = "public-gallery";

export const getCachedPublicEventFlags = unstable_cache(
  async () => {
    const events = await prisma.event.findMany({
      select: { date: true, time: true, bookingOpen: true },
    });
    const openCount = events.filter(
      (ev) => !isEventEnded(ev.date, ev.time) && ev.bookingOpen,
    ).length;
    return {
      hasNew: openCount > 0,
      hasBookable: openCount > 0,
    };
  },
  ["public-home-event-flags-v1"],
  { revalidate: 60, tags: [PUBLIC_EVENTS_CACHE_TAG] },
);

export const getCachedActiveCarouselPosts = unstable_cache(
  async () => {
    const posts = await prisma.carouselPost.findMany({
      where: { active: true },
      orderBy: { order: "asc" },
      select: {
        id: true,
        imageUrl: true,
        imageWidth: true,
        imageHeight: true,
      },
    });
    return posts.map((post) => ({
      id: post.id,
      imageUrl: resolveImageUrl(post.imageUrl) ?? post.imageUrl,
      imageWidth: post.imageWidth,
      imageHeight: post.imageHeight,
    }));
  },
  ["public-home-carousel-v1"],
  { revalidate: 3600, tags: [PUBLIC_CAROUSEL_CACHE_TAG] },
);

export const getCachedPublicEventsSummary = unstable_cache(
  async () => {
    const events = await prisma.event.findMany({
      orderBy: { date: "desc" },
      take: 25,
      select: {
        id: true,
        slug: true,
        titleAr: true,
        titleEn: true,
        descriptionAr: true,
        descriptionEn: true,
        date: true,
        time: true,
        location: true,
        posterUrl: true,
        posterWidth: true,
        posterHeight: true,
        capacityType: true,
        capacity: true,
        bookingOpen: true,
      },
    });
    return events.map((ev) => ({
      ...ev,
      date: ev.date.toISOString(),
      posterUrl: resolveImageUrl(ev.posterUrl) ?? ev.posterUrl,
      ended: isEventEnded(ev.date, ev.time),
    }));
  },
  ["public-events-seo-summary-v1"],
  { revalidate: 60, tags: [PUBLIC_EVENTS_CACHE_TAG] },
);

export const getCachedHomeGalleryPhotos = unstable_cache(
  async (limit = 10) => {
    const photos = await prisma.galleryPhoto.findMany({
      where: { branchId: null, published: true },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        imageUrl: true,
        imageWidth: true,
        imageHeight: true,
        titleAr: true,
        titleEn: true,
        captionAr: true,
        captionEn: true,
        altAr: true,
        altEn: true,
        createdAt: true,
      },
    });
    return photos.map((photo) => ({
      ...photo,
      imageUrl: resolveImageUrl(photo.imageUrl) ?? photo.imageUrl,
    }));
  },
  ["public-home-gallery-v1"],
  { revalidate: 3600, tags: [PUBLIC_GALLERY_CACHE_TAG] },
);
