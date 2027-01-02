import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { logActivity } from "@/lib/audit";
import { resolveImageUrl } from "@/lib/content";
import { can, ForbiddenError, UnauthorizedError } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export interface AlbumActor {
  id: string;
  role: string;
  name?: string | null;
  email?: string | null;
}

export interface GalleryPhotoItem {
  id: string;
  imageUrl: string;
  imageWidth: number | null;
  imageHeight: number | null;
  titleAr?: string | null;
  titleEn?: string | null;
  captionAr: string | null;
  captionEn: string | null;
  altAr?: string | null;
  altEn?: string | null;
  category?: string | null;
  sortOrder?: number;
  published?: boolean;
  branchId?: string | null;
  createdAt: string;
}

export interface AlbumPreviewPhoto {
  id: string;
  imageUrl: string;
  imageWidth: number | null;
  imageHeight: number | null;
}

export interface PublicAlbumSummary {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  descriptionAr: string | null;
  descriptionEn: string | null;
  published: boolean;
  sortOrder: number;
  photoCount: number;
  coverUrl: string | null;
  coverWidth: number | null;
  coverHeight: number | null;
  coverPhotoId: string | null;
  previewUrls: string[];
  previewPhotos: AlbumPreviewPhoto[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminAlbumDetail extends PublicAlbumSummary {
  photos: Array<GalleryPhotoItem & { position: number; addedAt: string }>;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const createAlbumSchema = z.object({
  nameAr: z.string().trim().min(1, "Arabic name is required").max(120),
  nameEn: z.string().trim().max(120).optional().nullable(),
  descriptionAr: z.string().trim().max(1000).optional().nullable(),
  descriptionEn: z.string().trim().max(1000).optional().nullable(),
  slug: z
    .string()
    .trim()
    .max(100)
    .optional()
    .nullable()
    .refine((v) => !v || SLUG_RE.test(v), "Invalid slug format"),
  coverPhotoId: z.string().trim().max(128).optional().nullable(),
  published: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  photoIds: z.array(z.string().trim().min(1).max(128)).max(500).optional(),
});

export const updateAlbumSchema = createAlbumSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "At least one field must be updated",
);

export const setAlbumPhotosSchema = z.object({
  photoIds: z.array(z.string().trim().min(1).max(128)).max(500),
});

function encodeCursor(payload: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function decodePhotoCursor(cursor?: string | null): { createdAt: Date; id: string } | null {
  if (!cursor) return null;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as {
      c?: unknown;
      i?: unknown;
    };
    if (typeof parsed.c !== "string" || typeof parsed.i !== "string" || !parsed.i.trim()) {
      throw new Error("INVALID_CURSOR");
    }
    const dt = new Date(parsed.c);
    if (Number.isNaN(dt.getTime())) {
      throw new Error("INVALID_CURSOR");
    }
    return { createdAt: dt, id: parsed.i };
  } catch {
    throw new Error("INVALID_CURSOR");
  }
}

function decodeAlbumPhotoCursor(
  cursor?: string | null,
): { position: number; addedAt: Date; id: string } | null {
  if (!cursor) return null;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as {
      p?: unknown;
      a?: unknown;
      i?: unknown;
    };
    if (
      typeof parsed.p !== "number" ||
      !Number.isInteger(parsed.p) ||
      typeof parsed.a !== "string" ||
      typeof parsed.i !== "string" ||
      !parsed.i.trim()
    ) {
      throw new Error("INVALID_CURSOR");
    }
    const addedAt = new Date(parsed.a);
    if (Number.isNaN(addedAt.getTime())) {
      throw new Error("INVALID_CURSOR");
    }
    return { position: parsed.p, addedAt, id: parsed.i };
  } catch {
    throw new Error("INVALID_CURSOR");
  }
}

function slugifyAlbumName(input: string): string {
  const ascii = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 72);
  return ascii || `album-${randomBytes(3).toString("hex")}`;
}

async function ensureUniqueAlbumSlug(baseInput: string, excludeId?: string): Promise<string> {
  const base = slugifyAlbumName(baseInput);
  let candidate = base;
  let counter = 2;
  while (true) {
    const existing = await prisma.album.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing || existing.id === excludeId) {
      return candidate;
    }
    candidate = `${base}-${counter++}`;
  }
}

function mapPhotoItem(photo: {
  id: string;
  imageUrl: string;
  imageWidth: number | null;
  imageHeight: number | null;
  titleAr?: string | null;
  titleEn?: string | null;
  captionAr: string | null;
  captionEn: string | null;
  altAr?: string | null;
  altEn?: string | null;
  category?: string | null;
  sortOrder?: number;
  published?: boolean;
  branchId?: string | null;
  createdAt: Date;
}): GalleryPhotoItem {
  return {
    id: photo.id,
    imageUrl: resolveImageUrl(photo.imageUrl) ?? photo.imageUrl,
    imageWidth: photo.imageWidth,
    imageHeight: photo.imageHeight,
    titleAr: photo.titleAr ?? null,
    titleEn: photo.titleEn ?? null,
    captionAr: photo.captionAr,
    captionEn: photo.captionEn,
    altAr: photo.altAr ?? null,
    altEn: photo.altEn ?? null,
    category: photo.category ?? null,
    sortOrder: photo.sortOrder ?? 0,
    published: photo.published ?? true,
    branchId: photo.branchId ?? null,
    createdAt: photo.createdAt.toISOString(),
  };
}

function mapAlbumSummary(album: {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string | null;
  descriptionAr: string | null;
  descriptionEn: string | null;
  published: boolean;
  sortOrder: number;
  coverPhotoId: string | null;
  createdAt: Date;
  updatedAt: Date;
  coverPhoto: {
    id: string;
    imageUrl: string;
    imageWidth: number | null;
    imageHeight: number | null;
  } | null;
  photos: Array<{
    photo: {
      id: string;
      imageUrl: string;
      imageWidth: number | null;
      imageHeight: number | null;
    };
  }>;
  _count: { photos: number };
}): PublicAlbumSummary {
  const previewPhotos: AlbumPreviewPhoto[] = [];
  const seenIds = new Set<string>();

  const primary = album.coverPhoto ?? album.photos[0]?.photo ?? null;
  if (primary?.imageUrl) {
    const url = resolveImageUrl(primary.imageUrl) ?? primary.imageUrl;
    previewPhotos.push({
      id: primary.id,
      imageUrl: url,
      imageWidth: primary.imageWidth,
      imageHeight: primary.imageHeight,
    });
    seenIds.add(primary.id);
  }

  for (const item of album.photos) {
    if (previewPhotos.length >= 4) break;
    const p = item.photo;
    if (!p?.imageUrl || seenIds.has(p.id)) continue;
    seenIds.add(p.id);
    previewPhotos.push({
      id: p.id,
      imageUrl: resolveImageUrl(p.imageUrl) ?? p.imageUrl,
      imageWidth: p.imageWidth,
      imageHeight: p.imageHeight,
    });
  }

  const resolvedCover = previewPhotos[0]?.imageUrl ?? null;
  const previewUrls = previewPhotos.map((p) => p.imageUrl);

  return {
    id: album.id,
    slug: album.slug,
    nameAr: album.nameAr,
    nameEn: album.nameEn,
    descriptionAr: album.descriptionAr,
    descriptionEn: album.descriptionEn,
    published: album.published,
    sortOrder: album.sortOrder,
    photoCount: album._count.photos,
    coverUrl: resolvedCover,
    coverWidth: previewPhotos[0]?.imageWidth ?? null,
    coverHeight: previewPhotos[0]?.imageHeight ?? null,
    coverPhotoId: album.coverPhotoId,
    previewUrls,
    previewPhotos,
    createdAt: album.createdAt.toISOString(),
    updatedAt: album.updatedAt.toISOString(),
  };
}

export async function listPublicGalleryPhotosByCursor(params?: {
  cursor?: string | null;
  limit?: number;
  branchId?: string | null;
}) {
  const limit = Number.isFinite(params?.limit)
    ? Math.min(60, Math.max(1, Math.trunc(params!.limit!)))
    : 60;
  const decoded = decodePhotoCursor(params?.cursor);
  const scopeWhere: Prisma.GalleryPhotoWhereInput = {
    branchId: params?.branchId ? params.branchId : null,
    published: true,
  };

  const where: Prisma.GalleryPhotoWhereInput = decoded
    ? {
        ...scopeWhere,
        OR: [
          { createdAt: { lt: decoded.createdAt } },
          { createdAt: decoded.createdAt, id: { lt: decoded.id } },
        ],
      }
    : scopeWhere;

  const [rows, total] = await Promise.all([
    prisma.galleryPhoto.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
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
    prisma.galleryPhoto.count({ where: scopeWhere }),
  ]);

  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  const last = slice[slice.length - 1];
  const nextCursor =
    hasMore && last
      ? encodeCursor({ c: last.createdAt.toISOString(), i: last.id })
      : null;

  return {
    photos: slice.map(mapPhotoItem),
    nextCursor,
    hasMore,
    total,
  };
}

export async function listAlbums(params?: {
  actor?: AlbumActor | null;
  includeDrafts?: boolean;
  skip?: number;
  take?: number;
}) {
  const canManage = Boolean(params?.actor?.id && can(params.actor.role, "albums:manage"));
  const includeDrafts = Boolean(params?.includeDrafts && canManage);
  const skip = Number.isFinite(params?.skip) ? Math.max(0, Math.trunc(params!.skip!)) : 0;
  const take = Number.isFinite(params?.take)
    ? Math.min(60, Math.max(1, Math.trunc(params!.take!)))
    : 30;

  const where: Prisma.AlbumWhereInput = includeDrafts ? {} : { published: true };

  const [albums, total] = await Promise.all([
    prisma.album.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      skip,
      take,
      include: {
        coverPhoto: {
          select: { id: true, imageUrl: true, imageWidth: true, imageHeight: true },
        },
        photos: {
          take: 4,
          orderBy: [{ position: "asc" }, { addedAt: "asc" }, { id: "asc" }],
          select: {
            photo: {
              select: { id: true, imageUrl: true, imageWidth: true, imageHeight: true },
            },
          },
        },
        _count: { select: { photos: true } },
      },
    }),
    prisma.album.count({ where }),
  ]);

  return {
    albums: albums.map(mapAlbumSummary),
    total,
    hasMore: skip + albums.length < total,
  };
}

export async function getAlbumBySlug(params: {
  slug: string;
  actor?: AlbumActor | null;
  includeDrafts?: boolean;
  cursor?: string | null;
  limit?: number;
}) {
  const slug = params.slug.trim();
  if (!slug) return null;

  const canManage = Boolean(params.actor?.id && can(params.actor.role, "albums:manage"));
  const allowDraft = Boolean(params.includeDrafts && canManage);
  const limit = Number.isFinite(params.limit)
    ? Math.min(60, Math.max(1, Math.trunc(params.limit!)))
    : 60;
  const decoded = decodeAlbumPhotoCursor(params.cursor);

  const album = await prisma.album.findUnique({
    where: { slug },
    include: {
      coverPhoto: {
        select: { id: true, imageUrl: true, imageWidth: true, imageHeight: true },
      },
      photos: {
        take: 4,
        orderBy: [{ position: "asc" }, { addedAt: "asc" }, { id: "asc" }],
        select: {
          photo: {
            select: { id: true, imageUrl: true, imageWidth: true, imageHeight: true },
          },
        },
      },
      _count: { select: { photos: true } },
    },
  });

  if (!album || (!album.published && !allowDraft)) {
    return null;
  }

  const photoWhere: Prisma.AlbumPhotoWhereInput = decoded
    ? {
        albumId: album.id,
        OR: [
          { position: { gt: decoded.position } },
          { position: decoded.position, addedAt: { gt: decoded.addedAt } },
          {
            position: decoded.position,
            addedAt: decoded.addedAt,
            id: { gt: decoded.id },
          },
        ],
      }
    : { albumId: album.id };

  const rows = await prisma.albumPhoto.findMany({
    where: photoWhere,
    orderBy: [{ position: "asc" }, { addedAt: "asc" }, { id: "asc" }],
    take: limit + 1,
    include: {
      photo: {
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
      },
    },
  });

  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  const last = slice[slice.length - 1];
  const nextCursor =
    hasMore && last
      ? encodeCursor({ p: last.position, a: last.addedAt.toISOString(), i: last.id })
      : null;

  return {
    album: mapAlbumSummary(album),
    photos: slice.map((item) => ({
      ...mapPhotoItem(item.photo),
      position: item.position,
      addedAt: item.addedAt.toISOString(),
    })),
    nextCursor,
    hasMore,
  };
}

export async function getAdminAlbumDetailForActor(
  actor: AlbumActor | null,
  albumId: string,
): Promise<AdminAlbumDetail | null> {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "albums:manage")) throw new ForbiddenError();

  const album = await prisma.album.findUnique({
    where: { id: albumId },
    include: {
      coverPhoto: {
        select: { id: true, imageUrl: true, imageWidth: true, imageHeight: true },
      },
      photos: {
        orderBy: [{ position: "asc" }, { addedAt: "asc" }, { id: "asc" }],
        include: {
          photo: {
            select: {
              id: true,
              imageUrl: true,
              imageWidth: true,
              imageHeight: true,
              captionAr: true,
              captionEn: true,
              createdAt: true,
            },
          },
        },
      },
      _count: { select: { photos: true } },
    },
  });

  if (!album) return null;

  const summary = mapAlbumSummary({
    ...album,
    photos: album.photos.slice(0, 4).map((p) => ({
      photo: {
        id: p.photo.id,
        imageUrl: p.photo.imageUrl,
        imageWidth: p.photo.imageWidth,
        imageHeight: p.photo.imageHeight,
      },
    })),
  });

  return {
    ...summary,
    photos: album.photos.map((item) => ({
      ...mapPhotoItem(item.photo),
      position: item.position,
      addedAt: item.addedAt.toISOString(),
    })),
  };
}

async function validateExistingPhotoIds(photoIds: string[]): Promise<string[]> {
  const uniqueIds = Array.from(new Set(photoIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0) return [];
  const existing = await prisma.galleryPhoto.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true },
  });
  const validSet = new Set(existing.map((p) => p.id));
  if (validSet.size !== uniqueIds.length) {
    throw new Error("ONE_OR_MORE_PHOTOS_NOT_FOUND");
  }
  return uniqueIds;
}

export async function createAlbumForActor(
  actor: AlbumActor | null,
  rawInput: z.input<typeof createAlbumSchema>,
) {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "albums:manage")) throw new ForbiddenError();

  const input = createAlbumSchema.parse(rawInput);

  if (input.coverPhotoId) {
    const cover = await prisma.galleryPhoto.findUnique({
      where: { id: input.coverPhotoId },
      select: { id: true },
    });
    if (!cover) {
      throw new Error("COVER_PHOTO_NOT_FOUND");
    }
  }

  const orderedPhotoIds = input.photoIds
    ? await validateExistingPhotoIds(input.photoIds)
    : [];

  const slug = await ensureUniqueAlbumSlug(
    input.slug?.trim() || input.nameEn?.trim() || input.nameAr,
  );

  const album = await prisma.$transaction(async (tx) => {
    const created = await tx.album.create({
      data: {
        slug,
        nameAr: input.nameAr,
        nameEn: input.nameEn?.trim() || null,
        descriptionAr: input.descriptionAr?.trim() || null,
        descriptionEn: input.descriptionEn?.trim() || null,
        coverPhotoId: input.coverPhotoId?.trim() || orderedPhotoIds[0] || null,
        published: Boolean(input.published),
        sortOrder: input.sortOrder ?? 0,
        createdById: actor.id,
      },
      select: { id: true, slug: true, nameAr: true, nameEn: true, published: true },
    });

    if (orderedPhotoIds.length > 0) {
      await tx.albumPhoto.createMany({
        data: orderedPhotoIds.map((photoId, index) => ({
          albumId: created.id,
          photoId,
          position: index,
        })),
      });
    }

    return created;
  });

  await logActivity({
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    action: "album.create",
    targetType: "Album",
    targetId: album.id,
    targetName: album.nameEn || album.nameAr,
    details: {
      slug: album.slug,
      published: album.published,
      photoCount: orderedPhotoIds.length,
    },
  });

  return album;
}

export async function updateAlbumForActor(
  actor: AlbumActor | null,
  albumId: string,
  rawInput: z.input<typeof updateAlbumSchema>,
) {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "albums:manage")) throw new ForbiddenError();

  const input = updateAlbumSchema.parse(rawInput);

  const existing = await prisma.album.findUnique({
    where: { id: albumId },
    select: { id: true, slug: true, nameAr: true, nameEn: true, published: true },
  });
  if (!existing) {
    throw new Error("ALBUM_NOT_FOUND");
  }

  if (input.coverPhotoId) {
    const cover = await prisma.galleryPhoto.findUnique({
      where: { id: input.coverPhotoId },
      select: { id: true },
    });
    if (!cover) {
      throw new Error("COVER_PHOTO_NOT_FOUND");
    }
  }

  const orderedPhotoIds =
    input.photoIds !== undefined
      ? await validateExistingPhotoIds(input.photoIds)
      : undefined;

  const nextSlug =
    input.slug !== undefined && input.slug?.trim()
      ? await ensureUniqueAlbumSlug(input.slug.trim(), albumId)
      : existing.slug;

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.album.update({
      where: { id: albumId },
      data: {
        ...(input.nameAr !== undefined ? { nameAr: input.nameAr } : {}),
        ...(input.nameEn !== undefined ? { nameEn: input.nameEn?.trim() || null } : {}),
        ...(input.descriptionAr !== undefined
          ? { descriptionAr: input.descriptionAr?.trim() || null }
          : {}),
        ...(input.descriptionEn !== undefined
          ? { descriptionEn: input.descriptionEn?.trim() || null }
          : {}),
        ...(input.coverPhotoId !== undefined
          ? { coverPhotoId: input.coverPhotoId?.trim() || null }
          : {}),
        ...(input.published !== undefined ? { published: input.published } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        slug: nextSlug,
      },
      select: { id: true, slug: true, nameAr: true, nameEn: true, published: true },
    });

    if (orderedPhotoIds !== undefined) {
      await tx.albumPhoto.deleteMany({ where: { albumId } });
      if (orderedPhotoIds.length > 0) {
        await tx.albumPhoto.createMany({
          data: orderedPhotoIds.map((photoId, index) => ({
            albumId,
            photoId,
            position: index,
          })),
        });
      }
    }

    return row;
  });

  const action =
    input.published !== undefined && input.published !== existing.published
      ? input.published
        ? "album.publish"
        : "album.unpublish"
      : "album.update";

  await logActivity({
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    action,
    targetType: "Album",
    targetId: updated.id,
    targetName: updated.nameEn || updated.nameAr,
    details: {
      previousSlug: existing.slug,
      slug: updated.slug,
      published: updated.published,
      ...(orderedPhotoIds !== undefined ? { photoCount: orderedPhotoIds.length } : {}),
    },
  });

  return { updated, previousSlug: existing.slug };
}

export async function setAlbumPhotosForActor(
  actor: AlbumActor | null,
  albumId: string,
  photoIds: string[],
) {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "albums:manage")) throw new ForbiddenError();

  const parsed = setAlbumPhotosSchema.parse({ photoIds });
  const existing = await prisma.album.findUnique({
    where: { id: albumId },
    select: { id: true, slug: true, nameAr: true, nameEn: true, coverPhotoId: true },
  });
  if (!existing) {
    throw new Error("ALBUM_NOT_FOUND");
  }

  const orderedPhotoIds = await validateExistingPhotoIds(parsed.photoIds);

  await prisma.$transaction(async (tx) => {
    await tx.albumPhoto.deleteMany({ where: { albumId } });
    if (orderedPhotoIds.length > 0) {
      await tx.albumPhoto.createMany({
        data: orderedPhotoIds.map((photoId, index) => ({
          albumId,
          photoId,
          position: index,
        })),
      });
    }
    if (!existing.coverPhotoId && orderedPhotoIds[0]) {
      await tx.album.update({
        where: { id: albumId },
        data: { coverPhotoId: orderedPhotoIds[0] },
      });
    }
  });

  await logActivity({
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    action: "album.photos.update",
    targetType: "Album",
    targetId: existing.id,
    targetName: existing.nameEn || existing.nameAr,
    details: { slug: existing.slug, photoCount: orderedPhotoIds.length },
  });

  return { slug: existing.slug, photoCount: orderedPhotoIds.length };
}

export async function deleteAlbumForActor(
  actor: AlbumActor | null,
  albumId: string,
) {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "albums:manage")) throw new ForbiddenError();

  const existing = await prisma.album.findUnique({
    where: { id: albumId },
    select: { id: true, slug: true, nameAr: true, nameEn: true },
  });
  if (!existing) {
    throw new Error("ALBUM_NOT_FOUND");
  }

  await prisma.album.delete({ where: { id: albumId } });

  await logActivity({
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    action: "album.delete",
    targetType: "Album",
    targetId: existing.id,
    targetName: existing.nameEn || existing.nameAr,
    details: { slug: existing.slug },
  });

  return existing;
}

export async function searchAdminGalleryPhotosForActor(
  actor: AlbumActor | null,
  filters?: { query?: string; fromDate?: string; toDate?: string; take?: number },
): Promise<GalleryPhotoItem[]> {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "albums:manage")) throw new ForbiddenError();

  const where: Prisma.GalleryPhotoWhereInput = {};
  const q = filters?.query?.trim();
  if (q) {
    where.OR = [
      { captionAr: { contains: q, mode: "insensitive" } },
      { captionEn: { contains: q, mode: "insensitive" } },
    ];
  }

  const createdAtFilter: Prisma.DateTimeFilter = {};
  if (filters?.fromDate) {
    const start = new Date(filters.fromDate);
    if (!Number.isNaN(start.getTime())) {
      createdAtFilter.gte = start;
    }
  }
  if (filters?.toDate) {
    const end = new Date(filters.toDate);
    if (!Number.isNaN(end.getTime())) {
      end.setUTCHours(23, 59, 59, 999);
      createdAtFilter.lte = end;
    }
  }
  if (createdAtFilter.gte || createdAtFilter.lte) {
    where.createdAt = createdAtFilter;
  }

  const take = Number.isFinite(filters?.take)
    ? Math.min(200, Math.max(1, Math.trunc(filters!.take!)))
    : 120;

  const rows = await prisma.galleryPhoto.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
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
  });

  return rows.map(mapPhotoItem);
}
