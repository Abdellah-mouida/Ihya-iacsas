"use server";

import { safeRevalidatePath, safeRevalidateTag } from "@/lib/cache";
import { submitPublicUrlsToIndexNow } from "@/lib/indexnow";
import { PUBLIC_BRANCHES_CACHE_TAG } from "@/lib/branches/public-data";
import { PUBLIC_GALLERY_CACHE_TAG } from "@/lib/public-home-data";
import { deleteImageFromCloudinary } from "@/lib/cloudinary";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { logActivity } from "@/lib/audit";
import { resolveImageUrl } from "@/lib/content";
import { getPublicBranchSlug } from "@/lib/public-catalog";
import { readImageDimensions } from "@/lib/image-dimensions";
import { safeActionError } from "@/lib/safe-error";
import { hasValidImageMagicBytes, isSafePublicImageUrl } from "@/lib/upload-security";
import { listPublicGalleryPhotosByCursor } from "@/lib/services/albums";
import { processAndUploadAdminImage } from "@/lib/services/media-upload";

function parseOptionalText(formData: FormData, key: string): string | null {
  const val = formData.get(key);
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed || null;
}

function revalidateGalleryAndBranchPaths(branchSlugs: Array<string | null | undefined> = []) {
  safeRevalidateTag(PUBLIC_GALLERY_CACHE_TAG);
  safeRevalidateTag(PUBLIC_BRANCHES_CACHE_TAG);
  safeRevalidatePath("/");
  safeRevalidatePath("/en");
  safeRevalidatePath("/gallery");
  safeRevalidatePath("/en/gallery");
  safeRevalidatePath("/branches");
  safeRevalidatePath("/en/branches");
  safeRevalidatePath("/admin");
  safeRevalidatePath("/admin/gallery");
  safeRevalidatePath("/sitemap.xml");

  const urls = ["/", "/gallery", "/branches"];
  for (const raw of branchSlugs) {
    const slug = raw?.trim();
    if (!slug) continue;
    safeRevalidatePath(`/branches/${slug}`);
    safeRevalidatePath(`/en/branches/${slug}`);
    safeRevalidatePath(`/branches/${slug}/gallery`);
    safeRevalidatePath(`/en/branches/${slug}/gallery`);
    urls.push(`/branches/${slug}`, `/branches/${slug}/gallery`);
  }
  void submitPublicUrlsToIndexNow(urls);
}

export async function getPublicGalleryPhotosByCursor(
  cursor?: string | null,
  limit = 60,
  branchId?: string | null,
) {
  try {
    const res = await listPublicGalleryPhotosByCursor({ cursor, limit, branchId });
    return {
      success: true as const,
      photos: res.photos,
      nextCursor: res.nextCursor,
      hasMore: res.hasMore,
      total: res.total,
    };
  } catch (error) {
    console.error("Error fetching cursor gallery photos:", error);
    return {
      success: false as const,
      photos: [],
      nextCursor: null,
      hasMore: false,
      total: 0,
    };
  }
}

export async function getGalleryPhotos(filters?: {
  branchId?: string | null;
  published?: boolean | "all";
}) {
  try {
    await requirePermission("gallery:manage");
    const branchFilter = filters?.branchId?.trim() || "all";
    const where = {
      ...(branchFilter === "general"
        ? { branchId: null }
        : branchFilter !== "all"
          ? { branchId: branchFilter }
          : {}),
      ...(typeof filters?.published === "boolean" ? { published: filters.published } : {}),
    };

    const photos = await prisma.galleryPhoto.findMany({
      where,
      include: {
        branch: {
          select: { id: true, kind: true, geoId: true, nameAr: true, nameEn: true },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    });
    return {
      success: true,
      photos: photos.map((photo) => ({
        ...photo,
        imageUrl: resolveImageUrl(photo.imageUrl) ?? photo.imageUrl,
        branchSlug: photo.branch ? getPublicBranchSlug(photo.branch) : null,
      })),
    };
  } catch (error) {
    console.error("Error fetching gallery photos:", error);
    return {
      success: false,
      error: safeActionError(error, "Failed to fetch gallery photos"),
      photos: [],
    };
  }
}

export async function getAdminGalleryBranchOptions() {
  try {
    await requirePermission("gallery:manage");
    const branches = await prisma.branch.findMany({
      orderBy: [{ sortOrder: "asc" }, { nameAr: "asc" }],
      select: {
        id: true,
        kind: true,
        geoId: true,
        nameAr: true,
        nameEn: true,
        active: true,
      },
    });
    return {
      success: true as const,
      branches: branches.map((b) => ({
        ...b,
        slug: getPublicBranchSlug(b),
      })),
    };
  } catch (error) {
    return {
      success: false as const,
      error: safeActionError(error, "Failed to load branches"),
      branches: [],
    };
  }
}

export async function getPublicGalleryPhotos(
  skip = 0,
  take = 12,
  options?: { branchId?: string | null },
) {
  const offset = Number.isFinite(skip) ? Math.max(0, Math.trunc(skip)) : 0;
  const limit = Number.isFinite(take) ? Math.min(60, Math.max(1, Math.trunc(take))) : 12;
  const where = {
    branchId: options?.branchId ? options.branchId : null,
    published: true,
  };

  try {
    const [photos, total] = await Promise.all([
      prisma.galleryPhoto.findMany({
        where,
        orderBy: options?.branchId
          ? [{ sortOrder: "asc" }, { createdAt: "desc" }]
          : [{ createdAt: "desc" }],
        skip: offset,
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
      success: true,
      photos: photos.map((photo) => ({
        ...photo,
        imageUrl: resolveImageUrl(photo.imageUrl) ?? photo.imageUrl,
      })),
      hasMore: offset + photos.length < total,
    };
  } catch (error) {
    console.error("Error fetching public gallery photos:", error);
    return { success: false, photos: [], hasMore: false };
  }
}

export async function createGalleryPhoto(formData: FormData) {
  try {
    const user = await requirePermission("gallery:manage");
    const file = formData.get("image") as File | null;
    let imageUrl = parseOptionalText(formData, "imageUrl");
    const titleAr = parseOptionalText(formData, "titleAr");
    const titleEn = parseOptionalText(formData, "titleEn");
    const captionAr = parseOptionalText(formData, "captionAr");
    const captionEn = parseOptionalText(formData, "captionEn");
    const altAr = parseOptionalText(formData, "altAr");
    const altEn = parseOptionalText(formData, "altEn");
    const category = parseOptionalText(formData, "category");
    const rawBranchId = parseOptionalText(formData, "branchId");
    const branchId = rawBranchId && rawBranchId !== "general" ? rawBranchId : null;
    const rawSortOrder = formData.get("sortOrder");
    const sortOrder =
      typeof rawSortOrder === "string" && rawSortOrder.trim() !== "" && Number.isFinite(Number(rawSortOrder))
        ? Math.max(0, Math.min(10_000, Math.trunc(Number(rawSortOrder))))
        : 0;
    const rawPublished = formData.get("published");
    const published =
      rawPublished === null ? true : rawPublished === "true" || rawPublished === "1" || rawPublished === "on";

    let imageMetadata: Awaited<ReturnType<typeof readImageDimensions>> | null = null;
    let cloudinaryPublicId: string | null = null;

    if (!captionAr || !captionEn) {
      return {
        success: false,
        error: "Both Arabic and English captions are required.",
      };
    }
    if (captionAr.length > 500 || captionEn.length > 500) {
      return {
        success: false,
        error: "Captions must be 500 characters or fewer.",
      };
    }

    let branchSlug: string | null = null;
    if (branchId) {
      const branch = await prisma.branch.findUnique({
        where: { id: branchId },
        select: { id: true, kind: true, geoId: true, nameAr: true, nameEn: true },
      });
      if (!branch) {
        return { success: false, error: "Selected branch was not found." };
      }
      branchSlug = getPublicBranchSlug(branch);
    }

    if (file && file.size > 8 * 1024 * 1024) {
      return { success: false, error: "Image file size exceeds the 8MB limit." };
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
    if (file && file.size > 0 && !allowedTypes.includes(file.type)) {
      return { success: false, error: "Unsupported image format. Please select JPG, PNG, or WebP." };
    }

    if (file && file.size > 0) {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        if (!hasValidImageMagicBytes(buffer)) {
          return { success: false, error: "Invalid image file content." };
        }
        const folder = branchSlug
          ? (`ihyaa/branches/${branchSlug}` as const)
          : ("ihyaa-gallery" as const);
        try {
          const uploaded = await processAndUploadAdminImage(file, folder);
          imageUrl = uploaded.imageUrl;
          cloudinaryPublicId = uploaded.publicId;
          imageMetadata = {
            imageWidth: uploaded.imageWidth,
            imageHeight: uploaded.imageHeight,
          };
        } catch {
          imageMetadata = await readImageDimensions(buffer);
          if (!imageUrl) {
            return { success: false, error: "Image upload failed" };
          }
        }
      } catch {
        if (!imageUrl) {
          return { success: false, error: "Image upload failed" };
        }
      }
    }

    if (!imageUrl) {
      return { success: false, error: "Please select an image file to upload or enter an Image URL." };
    }
    if (!isSafePublicImageUrl(imageUrl)) {
      return { success: false, error: "Invalid image URL." };
    }

    const photo = await prisma.galleryPhoto.create({
      data: {
        imageUrl,
        ...(imageMetadata ?? { imageWidth: null, imageHeight: null }),
        titleAr,
        titleEn,
        captionAr,
        captionEn,
        altAr,
        altEn,
        category,
        sortOrder,
        published,
        cloudinaryPublicId,
        branchId,
      },
    });

    await logActivity({
      actorId: user.id,
      action: "GALLERY_CREATE",
      targetType: "GalleryPhoto",
      targetId: photo.id,
      details: { captionEn, captionAr, branchId, category, published, imageUrl },
    });

    revalidateGalleryAndBranchPaths(branchSlug ? [branchSlug] : []);

    return { success: true, photo };
  } catch (error) {
    console.error("Error creating gallery photo:", error);
    return {
      success: false,
      error: safeActionError(error, "Failed to save gallery photo"),
    };
  }
}

export async function updateGalleryPhoto(id: string, formData: FormData) {
  try {
    const user = await requirePermission("gallery:manage");
    const captionAr = parseOptionalText(formData, "captionAr");
    const captionEn = parseOptionalText(formData, "captionEn");

    if (!captionAr || !captionEn) {
      return {
        success: false,
        error: "Both Arabic and English captions are required.",
      };
    }
    if (captionAr.length > 500 || captionEn.length > 500) {
      return {
        success: false,
        error: "Captions must be 500 characters or fewer.",
      };
    }

    const existing = await prisma.galleryPhoto.findUnique({
      where: { id },
      include: {
        branch: { select: { id: true, kind: true, geoId: true, nameAr: true, nameEn: true } },
      },
    });
    if (!existing) {
      return { success: false, error: "Gallery photo not found" };
    }

    const file = formData.get("image") as File | null;
    const imageUrl = parseOptionalText(formData, "imageUrl");
    const hasBranchField = formData.has("branchId");
    const rawBranchId = parseOptionalText(formData, "branchId");
    const nextBranchId = hasBranchField
      ? rawBranchId && rawBranchId !== "general"
        ? rawBranchId
        : null
      : existing.branchId;

    let nextBranchSlug: string | null = null;
    if (nextBranchId) {
      const targetBranch = await prisma.branch.findUnique({
        where: { id: nextBranchId },
        select: { id: true, kind: true, geoId: true, nameAr: true, nameEn: true },
      });
      if (!targetBranch) {
        return { success: false, error: "Selected branch was not found." };
      }
      nextBranchSlug = getPublicBranchSlug(targetBranch);
    }

    if (file && file.size > 8 * 1024 * 1024) {
      return { success: false, error: "Image file size exceeds the 8MB limit." };
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
    if (file && file.size > 0 && !allowedTypes.includes(file.type)) {
      return { success: false, error: "Unsupported image format. Please select JPG, PNG, or WebP." };
    }

    const rawSortOrder = formData.get("sortOrder");
    const nextSortOrder =
      formData.has("sortOrder") &&
      typeof rawSortOrder === "string" &&
      rawSortOrder.trim() !== "" &&
      Number.isFinite(Number(rawSortOrder))
        ? Math.max(0, Math.min(10_000, Math.trunc(Number(rawSortOrder))))
        : existing.sortOrder;

    const rawPublished = formData.get("published");
    const nextPublished = formData.has("published")
      ? rawPublished === "true" || rawPublished === "1" || rawPublished === "on"
      : existing.published;

    const dataToUpdate: {
      titleAr?: string | null;
      titleEn?: string | null;
      captionAr?: string | null;
      captionEn?: string | null;
      altAr?: string | null;
      altEn?: string | null;
      category?: string | null;
      sortOrder?: number;
      published?: boolean;
      branchId?: string | null;
      imageUrl?: string;
      imageWidth?: number | null;
      imageHeight?: number | null;
      cloudinaryPublicId?: string | null;
    } = {
      titleAr: formData.has("titleAr") ? parseOptionalText(formData, "titleAr") : existing.titleAr,
      titleEn: formData.has("titleEn") ? parseOptionalText(formData, "titleEn") : existing.titleEn,
      captionAr,
      captionEn,
      altAr: formData.has("altAr") ? parseOptionalText(formData, "altAr") : existing.altAr,
      altEn: formData.has("altEn") ? parseOptionalText(formData, "altEn") : existing.altEn,
      category: formData.has("category") ? parseOptionalText(formData, "category") : existing.category,
      sortOrder: nextSortOrder,
      published: nextPublished,
      branchId: nextBranchId,
    };

    if (imageUrl && !isSafePublicImageUrl(imageUrl)) {
      return { success: false, error: "Invalid image URL." };
    }

    if (file && file.size > 0) {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        if (!hasValidImageMagicBytes(buffer)) {
          return { success: false, error: "Invalid image file content." };
        }
        const folder = nextBranchSlug
          ? (`ihyaa/branches/${nextBranchSlug}` as const)
          : ("ihyaa-gallery" as const);
        const uploaded = await processAndUploadAdminImage(file, folder);
        dataToUpdate.imageUrl = uploaded.imageUrl;
        dataToUpdate.imageWidth = uploaded.imageWidth;
        dataToUpdate.imageHeight = uploaded.imageHeight;
        dataToUpdate.cloudinaryPublicId = uploaded.publicId;
      } catch {
        if (imageUrl) {
          dataToUpdate.imageUrl = imageUrl;
          if (imageUrl !== existing.imageUrl) {
            dataToUpdate.imageWidth = null;
            dataToUpdate.imageHeight = null;
            dataToUpdate.cloudinaryPublicId = null;
          }
        } else {
          return {
            success: false,
            error: "Upload failed",
          };
        }
      }
    } else if (imageUrl && imageUrl !== existing.imageUrl) {
      dataToUpdate.imageUrl = imageUrl;
      dataToUpdate.imageWidth = null;
      dataToUpdate.imageHeight = null;
      dataToUpdate.cloudinaryPublicId = null;
    }

    const photo = await prisma.galleryPhoto.update({
      where: { id },
      data: dataToUpdate,
    });

    if (
      existing.imageUrl &&
      dataToUpdate.imageUrl &&
      existing.imageUrl !== dataToUpdate.imageUrl
    ) {
      deleteImageFromCloudinary(existing.imageUrl).catch((err) => {
        console.warn("[Cloudinary Warning] Cleanup of replaced gallery image failed:", err);
      });
    }

    await logActivity({
      actorId: user.id,
      action: "GALLERY_UPDATE",
      targetType: "GalleryPhoto",
      targetId: id,
      details: {
        captionEn,
        captionAr,
        branchId: nextBranchId,
        published: nextPublished,
        imageUrl: dataToUpdate.imageUrl,
      },
    });

    const prevSlug = existing.branch ? getPublicBranchSlug(existing.branch) : null;
    revalidateGalleryAndBranchPaths([prevSlug, nextBranchSlug]);

    return { success: true, photo };
  } catch (error) {
    console.error("Error updating gallery photo:", error);
    return {
      success: false,
      error: safeActionError(error, "Failed to update gallery photo"),
    };
  }
}

export async function deleteGalleryPhoto(id: string) {
  try {
    const user = await requirePermission("gallery:manage");
    const existing = await prisma.galleryPhoto.findUnique({
      where: { id },
      include: {
        branch: { select: { id: true, kind: true, geoId: true, nameAr: true, nameEn: true } },
      },
    });

    if (existing?.imageUrl) {
      await deleteImageFromCloudinary(existing.imageUrl);
    }

    await prisma.galleryPhoto.delete({
      where: { id },
    });

    await logActivity({
      actorId: user.id,
      action: "GALLERY_DELETE",
      targetType: "GalleryPhoto",
      targetId: id,
    });

    const branchSlug = existing?.branch ? getPublicBranchSlug(existing.branch) : null;
    revalidateGalleryAndBranchPaths(branchSlug ? [branchSlug] : []);

    return { success: true };
  } catch (error) {
    console.error("Error deleting gallery photo:", error);
    return {
      success: false,
      error: safeActionError(error, "Failed to delete gallery photo"),
    };
  }
}
