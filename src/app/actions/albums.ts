"use server";

import { safeRevalidatePath, safeRevalidateTag } from "@/lib/cache";
import { submitPublicUrlsToIndexNow } from "@/lib/indexnow";
import { PUBLIC_GALLERY_CACHE_TAG } from "@/lib/public-home-data";
import { requirePermission } from "@/lib/permissions";
import { safeActionError } from "@/lib/safe-error";
import {
  createAlbumForActor,
  deleteAlbumForActor,
  getAdminAlbumDetailForActor,
  getAlbumBySlug,
  listAlbums,
  searchAdminGalleryPhotosForActor,
  setAlbumPhotosForActor,
  updateAlbumForActor,
} from "@/lib/services/albums";

function revalidateGalleryAndAlbumPaths(slug?: string | null, shouldSubmitIndexNow = false) {
  safeRevalidateTag(PUBLIC_GALLERY_CACHE_TAG);
  safeRevalidatePath("/gallery");
  safeRevalidatePath("/en/gallery");
  safeRevalidatePath("/admin/gallery");
  if (slug) {
    safeRevalidatePath(`/gallery/albums/${slug}`);
    safeRevalidatePath(`/en/gallery/albums/${slug}`);
  }
  if (shouldSubmitIndexNow) {
    const paths = slug ? ["/gallery", `/gallery/albums/${slug}`] : ["/gallery"];
    void submitPublicUrlsToIndexNow(paths);
  }
}

export async function getPublicAlbums(skip = 0, take = 30) {
  try {
    const res = await listAlbums({ includeDrafts: false, skip, take });
    return { success: true as const, ...res };
  } catch (error) {
    console.error("Error fetching public albums:", error);
    return { success: false as const, albums: [], total: 0, hasMore: false };
  }
}

export async function getPublicAlbumDetail(
  slug: string,
  cursor?: string | null,
  limit = 60,
) {
  try {
    const res = await getAlbumBySlug({ slug, includeDrafts: false, cursor, limit });
    if (!res) {
      return { success: false as const, notFound: true as const };
    }
    return { success: true as const, ...res };
  } catch (error) {
    console.error("Error fetching album detail:", error);
    return {
      success: false as const,
      error: safeActionError(error, "Failed to load album"),
    };
  }
}

export async function getAdminAlbums() {
  try {
    const actor = await requirePermission("albums:manage");
    const res = await listAlbums({ actor, includeDrafts: true, skip: 0, take: 60 });
    return { success: true as const, albums: res.albums, total: res.total };
  } catch (error) {
    return {
      success: false as const,
      error: safeActionError(error, "Failed to fetch albums"),
      albums: [],
    };
  }
}

export async function getAdminAlbumDetail(albumId: string) {
  try {
    const actor = await requirePermission("albums:manage");
    const album = await getAdminAlbumDetailForActor(actor, albumId);
    if (!album) {
      return { success: false as const, error: "Album not found" };
    }
    return { success: true as const, album };
  } catch (error) {
    return {
      success: false as const,
      error: safeActionError(error, "Failed to fetch album"),
    };
  }
}

export async function createAdminAlbum(input: {
  nameAr: string;
  nameEn?: string | null;
  descriptionAr?: string | null;
  descriptionEn?: string | null;
  slug?: string | null;
  coverPhotoId?: string | null;
  published?: boolean;
  sortOrder?: number;
  photoIds?: string[];
}) {
  try {
    const actor = await requirePermission("albums:manage");
    const album = await createAlbumForActor(actor, input);
    revalidateGalleryAndAlbumPaths(album.slug, Boolean(album.published));
    return { success: true as const, album };
  } catch (error) {
    return {
      success: false as const,
      error: safeActionError(error, "Failed to create album"),
    };
  }
}

export async function updateAdminAlbum(
  albumId: string,
  input: {
    nameAr?: string;
    nameEn?: string | null;
    descriptionAr?: string | null;
    descriptionEn?: string | null;
    slug?: string | null;
    coverPhotoId?: string | null;
    published?: boolean;
    sortOrder?: number;
    photoIds?: string[];
  },
) {
  try {
    const actor = await requirePermission("albums:manage");
    const { updated, previousSlug } = await updateAlbumForActor(actor, albumId, input);
    revalidateGalleryAndAlbumPaths(updated.slug, Boolean(updated.published));
    if (previousSlug && previousSlug !== updated.slug) {
      revalidateGalleryAndAlbumPaths(previousSlug);
    }
    return { success: true as const, album: updated };
  } catch (error) {
    return {
      success: false as const,
      error: safeActionError(error, "Failed to update album"),
    };
  }
}

export async function updateAdminAlbumPhotos(albumId: string, photoIds: string[]) {
  try {
    const actor = await requirePermission("albums:manage");
    const res = await setAlbumPhotosForActor(actor, albumId, photoIds);
    revalidateGalleryAndAlbumPaths(res.slug);
    return { success: true as const, photoCount: res.photoCount };
  } catch (error) {
    return {
      success: false as const,
      error: safeActionError(error, "Failed to update album photos"),
    };
  }
}

export async function deleteAdminAlbum(albumId: string) {
  try {
    const actor = await requirePermission("albums:manage");
    const deleted = await deleteAlbumForActor(actor, albumId);
    revalidateGalleryAndAlbumPaths(deleted.slug);
    return { success: true as const };
  } catch (error) {
    return {
      success: false as const,
      error: safeActionError(error, "Failed to delete album"),
    };
  }
}

export async function searchAdminGalleryPhotosForPicker(filters?: {
  query?: string;
  fromDate?: string;
  toDate?: string;
}) {
  try {
    const actor = await requirePermission("albums:manage");
    const photos = await searchAdminGalleryPhotosForActor(actor, filters);
    return { success: true as const, photos };
  } catch (error) {
    return {
      success: false as const,
      error: safeActionError(error, "Failed to search photos"),
      photos: [],
    };
  }
}
