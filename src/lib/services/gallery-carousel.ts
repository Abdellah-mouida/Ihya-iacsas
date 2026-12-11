import { z } from "zod";
import { ApiError } from "@/lib/api/v1/errors";
import { logActivity } from "@/lib/audit";
import { safeRevalidatePath, safeRevalidateTag } from "@/lib/cache";
import { deleteImageFromCloudinary } from "@/lib/cloudinary";
import { resolveImageUrl } from "@/lib/content";
import { submitPublicUrlsToIndexNow } from "@/lib/indexnow";
import { can, ForbiddenError, UnauthorizedError } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  PUBLIC_CAROUSEL_CACHE_TAG,
  PUBLIC_GALLERY_CACHE_TAG,
} from "@/lib/public-home-data";
import { isSafePublicImageUrl } from "@/lib/upload-security";
import { processAndUploadAdminImage } from "./media-upload";

export interface MediaActor {
  id: string;
  role: string;
  name?: string | null;
  email?: string | null;
}

const captionSchema = z.object({
  captionAr: z.string().trim().min(1).max(500),
  captionEn: z.string().trim().min(1).max(500),
  imageUrl: z.string().trim().max(2000).optional().nullable(),
});

function refreshGalleryCaches() {
  safeRevalidateTag(PUBLIC_GALLERY_CACHE_TAG);
  safeRevalidatePath("/");
  safeRevalidatePath("/en");
  safeRevalidatePath("/gallery");
  safeRevalidatePath("/en/gallery");
  safeRevalidatePath("/admin");
  safeRevalidatePath("/admin/gallery");
  void submitPublicUrlsToIndexNow(["/", "/gallery"]);
}

function refreshCarouselCaches() {
  safeRevalidateTag(PUBLIC_CAROUSEL_CACHE_TAG);
  safeRevalidatePath("/");
  safeRevalidatePath("/admin");
  safeRevalidatePath("/admin/carousel");
}

function toGalleryPhotoDto(photo: {
  id: string;
  imageUrl: string;
  imageWidth: number | null;
  imageHeight: number | null;
  captionAr: string | null;
  captionEn: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: photo.id,
    imageUrl: resolveImageUrl(photo.imageUrl) ?? photo.imageUrl,
    imageWidth: photo.imageWidth,
    imageHeight: photo.imageHeight,
    captionAr: photo.captionAr,
    captionEn: photo.captionEn,
    createdAt: photo.createdAt.toISOString(),
    updatedAt: photo.updatedAt.toISOString(),
  };
}

function toCarouselPostDto(post: {
  id: string;
  imageUrl: string;
  imageWidth: number | null;
  imageHeight: number | null;
  order: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: post.id,
    imageUrl: resolveImageUrl(post.imageUrl) ?? post.imageUrl,
    imageWidth: post.imageWidth,
    imageHeight: post.imageHeight,
    order: post.order,
    active: post.active,
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
  };
}

export async function listAdminGalleryPhotosService(
  actor: MediaActor | null | undefined,
  params?: { cursor?: string | null; limit?: number; q?: string },
) {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "gallery:manage")) throw new ForbiddenError();

  const limit = Math.min(Math.max(Math.trunc(params?.limit ?? 30), 1), 60);
  const q = params?.q?.trim().slice(0, 120) || "";
  const cursor = params?.cursor?.trim() || null;

  const where = q
    ? {
        OR: [
          { captionAr: { contains: q, mode: "insensitive" as const } },
          { captionEn: { contains: q, mode: "insensitive" as const } },
        ],
      }
    : undefined;

  const [total, rows] = await prisma.$transaction([
    prisma.galleryPhoto.count({ where }),
    prisma.galleryPhoto.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: limit + 1,
    }),
  ]);

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return {
    photos: page.map(toGalleryPhotoDto),
    total,
    nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
  };
}

export async function createGalleryPhotoService(
  actor: MediaActor | null | undefined,
  input: {
    file?: File | null;
    imageUrl?: string | null;
    captionAr: string;
    captionEn: string;
  },
) {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "gallery:manage")) throw new ForbiddenError();

  const parsed = captionSchema.parse({
    captionAr: input.captionAr,
    captionEn: input.captionEn,
    imageUrl: input.imageUrl ?? null,
  });

  let finalUrl: string | null = parsed.imageUrl?.trim() || null;
  let imageWidth: number | null = null;
  let imageHeight: number | null = null;

  if (finalUrl && !isSafePublicImageUrl(finalUrl)) {
    throw new ApiError(400, "INVALID_IMAGE_URL", "Invalid image URL");
  }

  if (input.file && input.file.size > 0) {
    const uploaded = await processAndUploadAdminImage(
      input.file,
      "ihyaa-gallery",
    );
    finalUrl = uploaded.imageUrl;
    imageWidth = uploaded.imageWidth;
    imageHeight = uploaded.imageHeight;
  }

  if (!finalUrl) {
    throw new ApiError(
      400,
      "IMAGE_REQUIRED",
      "Provide an image file or a valid imageUrl",
    );
  }

  const photo = await prisma.galleryPhoto.create({
    data: {
      imageUrl: finalUrl,
      imageWidth,
      imageHeight,
      captionAr: parsed.captionAr,
      captionEn: parsed.captionEn,
    },
  });

  await logActivity({
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "GALLERY_CREATE",
    targetType: "GalleryPhoto",
    targetId: photo.id,
    details: {
      captionEn: parsed.captionEn,
      captionAr: parsed.captionAr,
      imageUrl: finalUrl,
    },
  });

  refreshGalleryCaches();
  return toGalleryPhotoDto(photo);
}

export async function updateGalleryPhotoService(
  actor: MediaActor | null | undefined,
  id: string,
  input: {
    file?: File | null;
    imageUrl?: string | null;
    captionAr?: string | null;
    captionEn?: string | null;
  },
) {
  if (!actor?.id) throw new UnauthorizedError();
  if (actor.role !== "ADMIN") throw new ForbiddenError();

  const existing = await prisma.galleryPhoto.findUnique({ where: { id } });
  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Gallery photo not found");
  }

  const nextCaptionAr =
    input.captionAr !== undefined
      ? input.captionAr?.trim() || ""
      : (existing.captionAr ?? "");
  const nextCaptionEn =
    input.captionEn !== undefined
      ? input.captionEn?.trim() || ""
      : (existing.captionEn ?? "");

  const parsed = captionSchema.parse({
    captionAr: nextCaptionAr,
    captionEn: nextCaptionEn,
    imageUrl: input.imageUrl ?? null,
  });

  const dataToUpdate: {
    captionAr: string;
    captionEn: string;
    imageUrl?: string;
    imageWidth?: number | null;
    imageHeight?: number | null;
  } = {
    captionAr: parsed.captionAr,
    captionEn: parsed.captionEn,
  };

  if (parsed.imageUrl && !isSafePublicImageUrl(parsed.imageUrl)) {
    throw new ApiError(400, "INVALID_IMAGE_URL", "Invalid image URL");
  }

  if (input.file && input.file.size > 0) {
    const uploaded = await processAndUploadAdminImage(
      input.file,
      "ihyaa-gallery",
    );
    dataToUpdate.imageUrl = uploaded.imageUrl;
    dataToUpdate.imageWidth = uploaded.imageWidth;
    dataToUpdate.imageHeight = uploaded.imageHeight;
  } else if (parsed.imageUrl && parsed.imageUrl !== existing.imageUrl) {
    dataToUpdate.imageUrl = parsed.imageUrl;
    dataToUpdate.imageWidth = null;
    dataToUpdate.imageHeight = null;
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
    void deleteImageFromCloudinary(existing.imageUrl);
  }

  await logActivity({
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "GALLERY_UPDATE",
    targetType: "GalleryPhoto",
    targetId: id,
    details: {
      captionEn: dataToUpdate.captionEn,
      captionAr: dataToUpdate.captionAr,
      ...(dataToUpdate.imageUrl ? { imageUrl: dataToUpdate.imageUrl } : {}),
    },
  });

  refreshGalleryCaches();
  return toGalleryPhotoDto(photo);
}

export async function deleteGalleryPhotoService(
  actor: MediaActor | null | undefined,
  id: string,
) {
  if (!actor?.id) throw new UnauthorizedError();
  if (actor.role !== "ADMIN") throw new ForbiddenError();

  const existing = await prisma.galleryPhoto.findUnique({ where: { id } });
  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Gallery photo not found");
  }

  if (existing.imageUrl) {
    await deleteImageFromCloudinary(existing.imageUrl);
  }

  await prisma.galleryPhoto.delete({ where: { id } });

  await logActivity({
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "GALLERY_DELETE",
    targetType: "GalleryPhoto",
    targetId: id,
  });

  refreshGalleryCaches();
  return { deleted: true, id };
}

export async function listAdminCarouselPostsService(
  actor: MediaActor | null | undefined,
) {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "carousel:manage")) throw new ForbiddenError();

  const posts = await prisma.carouselPost.findMany({
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
  });
  return posts.map(toCarouselPostDto);
}

export async function createCarouselPostService(
  actor: MediaActor | null | undefined,
  input: {
    file?: File | null;
    imageUrl?: string | null;
    order?: number;
    active?: boolean;
  },
) {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "carousel:manage")) throw new ForbiddenError();

  let finalUrl = input.imageUrl?.trim() || null;
  let imageWidth: number | null = null;
  let imageHeight: number | null = null;

  if (finalUrl && !isSafePublicImageUrl(finalUrl)) {
    throw new ApiError(400, "INVALID_IMAGE_URL", "Invalid image URL");
  }

  if (input.file && input.file.size > 0) {
    const uploaded = await processAndUploadAdminImage(
      input.file,
      "ihyaa-carousel",
    );
    finalUrl = uploaded.imageUrl;
    imageWidth = uploaded.imageWidth;
    imageHeight = uploaded.imageHeight;
  }

  if (!finalUrl) {
    throw new ApiError(
      400,
      "IMAGE_REQUIRED",
      "Provide an image file or a valid imageUrl",
    );
  }

  const order = input.order ?? 0;
  if (!Number.isInteger(order) || order < 0) {
    throw new ApiError(400, "INVALID_ORDER", "Invalid order value");
  }
  const active = input.active ?? true;

  const post = await prisma.carouselPost.create({
    data: {
      imageUrl: finalUrl,
      imageWidth,
      imageHeight,
      order,
      active,
    },
  });

  await logActivity({
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "CAROUSEL_CREATE",
    targetType: "CarouselPost",
    targetId: post.id,
    details: { imageUrl: finalUrl, order, active },
  });

  refreshCarouselCaches();
  return toCarouselPostDto(post);
}

export async function updateCarouselPostService(
  actor: MediaActor | null | undefined,
  id: string,
  input: {
    file?: File | null;
    imageUrl?: string | null;
    order?: number;
    active?: boolean;
  },
) {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "carousel:manage")) throw new ForbiddenError();

  const existing = await prisma.carouselPost.findUnique({ where: { id } });
  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Carousel post not found");
  }

  const dataToUpdate: {
    order?: number;
    active?: boolean;
    imageUrl?: string;
    imageWidth?: number | null;
    imageHeight?: number | null;
  } = {};

  if (input.order !== undefined) {
    if (!Number.isInteger(input.order) || input.order < 0) {
      throw new ApiError(400, "INVALID_ORDER", "Invalid order value");
    }
    dataToUpdate.order = input.order;
  }
  if (input.active !== undefined) {
    dataToUpdate.active = input.active;
  }

  const cleanUrl = input.imageUrl?.trim() || null;
  if (cleanUrl && !isSafePublicImageUrl(cleanUrl)) {
    throw new ApiError(400, "INVALID_IMAGE_URL", "Invalid image URL");
  }

  if (input.file && input.file.size > 0) {
    const uploaded = await processAndUploadAdminImage(
      input.file,
      "ihyaa-carousel",
    );
    dataToUpdate.imageUrl = uploaded.imageUrl;
    dataToUpdate.imageWidth = uploaded.imageWidth;
    dataToUpdate.imageHeight = uploaded.imageHeight;
  } else if (cleanUrl && cleanUrl !== existing.imageUrl) {
    dataToUpdate.imageUrl = cleanUrl;
    dataToUpdate.imageWidth = null;
    dataToUpdate.imageHeight = null;
  }

  if (Object.keys(dataToUpdate).length === 0) {
    throw new ApiError(400, "VALIDATION_ERROR", "At least one field must be updated");
  }

  const post = await prisma.carouselPost.update({
    where: { id },
    data: dataToUpdate,
  });

  if (
    existing.imageUrl &&
    dataToUpdate.imageUrl &&
    existing.imageUrl !== dataToUpdate.imageUrl
  ) {
    void deleteImageFromCloudinary(existing.imageUrl);
  }

  const isOnlyToggle =
    Object.keys(dataToUpdate).length === 1 &&
    typeof dataToUpdate.active === "boolean";

  await logActivity({
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: isOnlyToggle ? "CAROUSEL_TOGGLE" : "CAROUSEL_UPDATE",
    targetType: "CarouselPost",
    targetId: id,
    details: dataToUpdate,
  });

  refreshCarouselCaches();
  return toCarouselPostDto(post);
}

export async function deleteCarouselPostService(
  actor: MediaActor | null | undefined,
  id: string,
) {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "carousel:manage")) throw new ForbiddenError();

  const existing = await prisma.carouselPost.findUnique({ where: { id } });
  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Carousel post not found");
  }

  if (existing.imageUrl) {
    await deleteImageFromCloudinary(existing.imageUrl);
  }
  await prisma.carouselPost.delete({ where: { id } });

  await logActivity({
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "CAROUSEL_DELETE",
    targetType: "CarouselPost",
    targetId: id,
  });

  refreshCarouselCaches();
  return { deleted: true, id };
}

export async function reorderCarouselPostsService(
  actor: MediaActor | null | undefined,
  ids: string[],
) {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "carousel:manage")) throw new ForbiddenError();

  const uniqueIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0 || uniqueIds.length > 100) {
    throw new ApiError(400, "VALIDATION_ERROR", "Provide 1 to 100 post ids");
  }

  const existing = await prisma.carouselPost.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true },
  });
  if (existing.length !== uniqueIds.length) {
    throw new ApiError(404, "NOT_FOUND", "One or more carousel posts not found");
  }

  await prisma.$transaction(
    uniqueIds.map((id, idx) =>
      prisma.carouselPost.update({
        where: { id },
        data: { order: idx },
      }),
    ),
  );

  await logActivity({
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "CAROUSEL_REORDER",
    targetType: "CarouselPost",
    details: { ids: uniqueIds },
  });

  refreshCarouselCaches();
  return listAdminCarouselPostsService(actor);
}
