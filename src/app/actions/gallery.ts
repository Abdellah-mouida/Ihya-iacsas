"use server";

import { safeRevalidatePath, safeRevalidateTag } from "@/lib/cache";
import { submitPublicUrlsToIndexNow } from "@/lib/indexnow";
import { PUBLIC_GALLERY_CACHE_TAG } from "@/lib/public-home-data";
import { deleteImageFromCloudinary, uploadImageToCloudinary } from "@/lib/cloudinary";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { logActivity } from "@/lib/audit";
import { resolveImageUrl } from "@/lib/content";
import { readImageDimensions } from "@/lib/image-dimensions";
import { safeActionError } from "@/lib/safe-error";
import { hasValidImageMagicBytes, isSafePublicImageUrl } from "@/lib/upload-security";
import { listPublicGalleryPhotosByCursor } from "@/lib/services/albums";

export async function getPublicGalleryPhotosByCursor(cursor?: string | null, limit = 60) {
  try {
    const res = await listPublicGalleryPhotosByCursor({ cursor, limit });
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

export async function getGalleryPhotos() {
  try {
    const photos = await prisma.galleryPhoto.findMany({
      orderBy: { createdAt: "desc" },
    });
    return {
      success: true,
      photos: photos.map((photo) => ({
        ...photo,
        imageUrl: resolveImageUrl(photo.imageUrl) ?? photo.imageUrl,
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

export async function getPublicGalleryPhotos(skip = 0, take = 12) {
  const offset = Number.isFinite(skip) ? Math.max(0, Math.trunc(skip)) : 0;
  const limit = Number.isFinite(take) ? Math.min(60, Math.max(1, Math.trunc(take))) : 12;

  try {
    const [photos, total] = await Promise.all([
      prisma.galleryPhoto.findMany({
        orderBy: { createdAt: "desc" },
        skip: offset,
        take: limit,
        select: {
          id: true,
          imageUrl: true,
          imageWidth: true,
          imageHeight: true,
          captionAr: true,
          captionEn: true,
          createdAt: true,
        },
      }),
      prisma.galleryPhoto.count(),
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
    let imageUrl = (formData.get("imageUrl") as string | null)?.trim() || null;
    const captionAr = (formData.get("captionAr") as string)?.trim() || null;
    const captionEn = (formData.get("captionEn") as string)?.trim() || null;
    let imageMetadata: Awaited<ReturnType<typeof readImageDimensions>> | null = null;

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
        imageMetadata = await readImageDimensions(buffer);
        imageUrl = await uploadImageToCloudinary(buffer, "ihyaa-gallery");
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
        captionAr,
        captionEn,
      },
    });

    await logActivity({
      actorId: user.id,
      action: "GALLERY_CREATE",
      targetType: "GalleryPhoto",
      targetId: photo.id,
      details: { captionEn, captionAr, imageUrl },
    });

    safeRevalidateTag(PUBLIC_GALLERY_CACHE_TAG);
    safeRevalidatePath("/");
    safeRevalidatePath("/en");
    safeRevalidatePath("/gallery");
    safeRevalidatePath("/en/gallery");
    safeRevalidatePath("/admin");
    safeRevalidatePath("/admin/gallery");

    void submitPublicUrlsToIndexNow(["/", "/gallery"]);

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
    const captionAr = (formData.get("captionAr") as string)?.trim() || null;
    const captionEn = (formData.get("captionEn") as string)?.trim() || null;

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
      select: { imageUrl: true },
    });
    if (!existing) {
      return { success: false, error: "Gallery photo not found" };
    }

    const file = formData.get("image") as File | null;
    const imageUrl = (formData.get("imageUrl") as string | null)?.trim() || null;

    if (file && file.size > 8 * 1024 * 1024) {
      return { success: false, error: "Image file size exceeds the 8MB limit." };
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
    if (file && file.size > 0 && !allowedTypes.includes(file.type)) {
      return { success: false, error: "Unsupported image format. Please select JPG, PNG, or WebP." };
    }

    const dataToUpdate: {
      captionAr?: string | null;
      captionEn?: string | null;
      imageUrl?: string;
      imageWidth?: number | null;
      imageHeight?: number | null;
    } = {
      captionAr,
      captionEn,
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
        Object.assign(dataToUpdate, await readImageDimensions(buffer));
        dataToUpdate.imageUrl = await uploadImageToCloudinary(buffer, "ihyaa-gallery");
      } catch {
        if (imageUrl) {
          dataToUpdate.imageUrl = imageUrl;
          if (imageUrl !== existing.imageUrl) {
            dataToUpdate.imageWidth = null;
            dataToUpdate.imageHeight = null;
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
    }

    const photo = await prisma.galleryPhoto.update({
      where: { id },
      data: dataToUpdate,
    });

    // Clean up replaced image in Cloudinary if imageUrl was replaced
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
      details: { captionEn, captionAr, imageUrl: dataToUpdate.imageUrl },
    });

    safeRevalidateTag(PUBLIC_GALLERY_CACHE_TAG);
    safeRevalidatePath("/");
    safeRevalidatePath("/en");
    safeRevalidatePath("/gallery");
    safeRevalidatePath("/en/gallery");
    safeRevalidatePath("/admin");
    safeRevalidatePath("/admin/gallery");

    void submitPublicUrlsToIndexNow(["/", "/gallery"]);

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
      select: { imageUrl: true },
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

    safeRevalidateTag(PUBLIC_GALLERY_CACHE_TAG);
    safeRevalidatePath("/");
    safeRevalidatePath("/en");
    safeRevalidatePath("/gallery");
    safeRevalidatePath("/en/gallery");
    safeRevalidatePath("/admin");
    safeRevalidatePath("/admin/gallery");

    void submitPublicUrlsToIndexNow(["/", "/gallery"]);

    return { success: true };
  } catch (error) {
    console.error("Error deleting gallery photo:", error);
    return {
      success: false,
      error: safeActionError(error, "Failed to delete gallery photo"),
    };
  }
}
