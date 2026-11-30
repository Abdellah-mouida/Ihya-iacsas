"use server";

import { safeRevalidatePath, safeRevalidateTag } from "@/lib/cache";
import { PUBLIC_CAROUSEL_CACHE_TAG } from "@/lib/public-home-data";
import { deleteImageFromCloudinary, uploadImageToCloudinary } from "@/lib/cloudinary";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { logActivity } from "@/lib/audit";
import { resolveImageUrl } from "@/lib/content";
import { readImageDimensions } from "@/lib/image-dimensions";
import { safeActionError } from "@/lib/safe-error";
import {
  hasValidImageMagicBytes,
  isSafePublicImageUrl,
} from "@/lib/upload-security";

export async function getCarouselPosts(onlyActive = false) {
  try {
    if (!onlyActive) {
      await requirePermission("carousel:manage");
    }
    const posts = await prisma.carouselPost.findMany({
      where: onlyActive ? { active: true } : undefined,
      orderBy: { order: "asc" },
    });
    return {
      success: true,
      posts: posts.map((post) => ({
        ...post,
        imageUrl: resolveImageUrl(post.imageUrl) ?? post.imageUrl,
      })),
    };
  } catch (error) {
    console.error("Error fetching carousel posts:", error);
    return {
      success: false,
      error: safeActionError(error, "Failed to fetch carousel posts"),
      posts: [],
    };
  }
}

export async function createCarouselPost(formData: FormData) {
  try {
    const user = await requirePermission("carousel:manage");
    const file = formData.get("image") as File | null;
    const orderStr = formData.get("order") as string;
    const activeStr = formData.get("active") as string;
    let imageMetadata: Awaited<ReturnType<typeof readImageDimensions>> | null = null;

    let imageUrl = (formData.get("imageUrl") as string | null)?.trim() || null;
    if (imageUrl && !isSafePublicImageUrl(imageUrl)) {
      return { success: false, error: "Invalid image URL." };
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
          return { success: false, error: "Unsupported image format. Please select JPG, PNG, or WebP." };
        }
        imageMetadata = await readImageDimensions(buffer);
        imageUrl = await uploadImageToCloudinary(buffer, "ihyaa-carousel");
      } catch (uploadErr) {
        if (!imageUrl) {
          console.error("Error uploading carousel image:", uploadErr);
          return { success: false, error: "Image upload failed" };
        }
      }
    }

    if (!imageUrl) {
      return { success: false, error: "Please select an image file to upload or enter an Image URL." };
    }

    const order = orderStr && orderStr.trim() ? Number.parseInt(orderStr.trim(), 10) : 0;
    if (!Number.isInteger(order) || order < 0) {
      return { success: false, error: "Invalid order value" };
    }
    const active = activeStr === "true" || activeStr === "on";

    const post = await prisma.carouselPost.create({
      data: {
        imageUrl,
        ...(imageMetadata ?? { imageWidth: null, imageHeight: null }),
        order,
        active,
      },
    });

    await logActivity({
      actorId: user.id,
      action: "CAROUSEL_CREATE",
      targetType: "CarouselPost",
      targetId: post.id,
      details: { imageUrl, order, active },
    });

    safeRevalidateTag(PUBLIC_CAROUSEL_CACHE_TAG);
    safeRevalidatePath("/");
    safeRevalidatePath("/admin");
    safeRevalidatePath("/admin/carousel");

    return { success: true, post };
  } catch (error) {
    console.error("Error creating carousel post:", error);
    return {
      success: false,
      error: safeActionError(error, "Failed to save carousel post to database"),
    };
  }
}

export async function updateCarouselPost(id: string, formData: FormData) {
  try {
    const user = await requirePermission("carousel:manage");
    const existing = await prisma.carouselPost.findUnique({
      where: { id },
      select: { imageUrl: true },
    });
    if (!existing) {
      return { success: false, error: "Carousel post not found" };
    }

    const file = formData.get("image") as File | null;
    const orderStr = formData.get("order") as string;
    const activeStr = formData.get("active") as string;
    const imageUrl = (formData.get("imageUrl") as string | null)?.trim() || null;
    if (imageUrl && !isSafePublicImageUrl(imageUrl)) {
      return { success: false, error: "Invalid image URL." };
    }

    if (file && file.size > 8 * 1024 * 1024) {
      return { success: false, error: "Image file size exceeds the 8MB limit." };
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
    if (file && file.size > 0 && !allowedTypes.includes(file.type)) {
      return { success: false, error: "Unsupported image format. Please select JPG, PNG, or WebP." };
    }

    const dataToUpdate: {
      order?: number;
      active?: boolean;
      imageUrl?: string;
      imageWidth?: number | null;
      imageHeight?: number | null;
    } = {};

    if (orderStr !== null && orderStr !== undefined && orderStr.trim() !== "") {
      const parsedOrder = Number.parseInt(orderStr.trim(), 10);
      if (!Number.isInteger(parsedOrder) || parsedOrder < 0) {
        return { success: false, error: "Invalid order value" };
      }
      dataToUpdate.order = parsedOrder;
    }

    if (activeStr !== null && activeStr !== undefined) {
      dataToUpdate.active = activeStr === "true" || activeStr === "on";
    }

    if (file && file.size > 0) {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        if (!hasValidImageMagicBytes(buffer)) {
          return { success: false, error: "Unsupported image format. Please select JPG, PNG, or WebP." };
        }
        Object.assign(dataToUpdate, await readImageDimensions(buffer));
        dataToUpdate.imageUrl = await uploadImageToCloudinary(buffer, "ihyaa-carousel");
      } catch (uploadErr) {
        if (imageUrl) {
          dataToUpdate.imageUrl = imageUrl;
          if (imageUrl !== existing.imageUrl) {
            dataToUpdate.imageWidth = null;
            dataToUpdate.imageHeight = null;
          }
        } else {
          console.error("Error uploading carousel image:", uploadErr);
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

    const post = await prisma.carouselPost.update({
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
        console.warn("[Cloudinary Warning] Cleanup of replaced carousel image failed:", err);
      });
    }

    await logActivity({
      actorId: user.id,
      action: "CAROUSEL_UPDATE",
      targetType: "CarouselPost",
      targetId: id,
      details: dataToUpdate,
    });

    safeRevalidateTag(PUBLIC_CAROUSEL_CACHE_TAG);
    safeRevalidatePath("/");
    safeRevalidatePath("/admin");
    safeRevalidatePath("/admin/carousel");

    return { success: true, post };
  } catch (error) {
    console.error("Error updating carousel post:", error);
    return {
      success: false,
      error: safeActionError(error, "Failed to update carousel post"),
    };
  }
}

export async function toggleCarouselActive(id: string, active: boolean) {
  try {
    const user = await requirePermission("carousel:manage");
    const post = await prisma.carouselPost.update({
      where: { id },
      data: { active },
    });

    await logActivity({
      actorId: user.id,
      action: "CAROUSEL_TOGGLE",
      targetType: "CarouselPost",
      targetId: id,
      details: { active },
    });

    safeRevalidateTag(PUBLIC_CAROUSEL_CACHE_TAG);
    safeRevalidatePath("/");
    safeRevalidatePath("/admin");
    safeRevalidatePath("/admin/carousel");

    return { success: true, post };
  } catch (error) {
    console.error("Error toggling carousel post:", error);
    return {
      success: false,
      error: safeActionError(error, "Failed to toggle carousel post active status"),
    };
  }
}

export async function deleteCarouselPost(id: string) {
  try {
    const user = await requirePermission("carousel:manage");
    const existing = await prisma.carouselPost.findUnique({
      where: { id },
      select: { imageUrl: true },
    });

    if (existing?.imageUrl) {
      await deleteImageFromCloudinary(existing.imageUrl);
    }

    await prisma.carouselPost.delete({
      where: { id },
    });

    await logActivity({
      actorId: user.id,
      action: "CAROUSEL_DELETE",
      targetType: "CarouselPost",
      targetId: id,
    });

    safeRevalidateTag(PUBLIC_CAROUSEL_CACHE_TAG);
    safeRevalidatePath("/");
    safeRevalidatePath("/admin");
    safeRevalidatePath("/admin/carousel");

    return { success: true };
  } catch (error) {
    console.error("Error deleting carousel post:", error);
    return {
      success: false,
      error: safeActionError(error, "Failed to delete carousel post"),
    };
  }
}
