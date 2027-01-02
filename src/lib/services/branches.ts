import { MOROCCAN_CITIES, MOROCCAN_REGIONS } from "@/data/morocco";
import { ApiError } from "@/lib/api/v1/errors";
import { logActivity } from "@/lib/audit";
import {
  confidenceLevel,
  inferRegionFromCoordinate,
  isWithinMoroccoBounds,
} from "@/lib/branches/region-inference";
import {
  createUniqueBranch,
  findUniqueBranchConflict,
  normalizeBranchNameKey,
} from "@/lib/branches/uniqueness";
import { branchInputSchema } from "@/lib/branches/validation";
import { safeRevalidatePath, safeRevalidateTag } from "@/lib/cache";
import { submitPublicUrlsToIndexNow } from "@/lib/indexnow";
import { can, ForbiddenError, UnauthorizedError } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const BRANCHES_TAG = "public-home-branches";

export interface BranchActor {
  id: string;
  role: string;
  name?: string | null;
  email?: string | null;
}

export class BranchConflictError extends Error {
  conflict: {
    type: "name" | "geoId" | "distance";
    id: string;
    nameAr: string;
    nameEn: string | null;
    distanceKm?: number;
  };

  constructor(conflict: BranchConflictError["conflict"]) {
    super("A branch already represents this name or location");
    this.conflict = conflict;
  }
}

function assertBranchPermission(actor: BranchActor | null | undefined) {
  if (!actor?.id) throw new UnauthorizedError();
  if (!can(actor.role, "branches:manage")) throw new ForbiddenError();
}

function refreshBranchViews(slug?: string | null) {
  safeRevalidateTag(BRANCHES_TAG);
  safeRevalidatePath("/", "page");
  safeRevalidatePath("/en", "page");
  safeRevalidatePath("/branches", "page");
  safeRevalidatePath("/en/branches", "page");
  safeRevalidatePath("/admin/branches", "page");
  const urls = ["/", "/branches"];
  if (slug) {
    safeRevalidatePath(`/branches/${slug}`, "page");
    safeRevalidatePath(`/en/branches/${slug}`, "page");
    safeRevalidatePath(`/branches/${slug}/gallery`, "page");
    safeRevalidatePath(`/en/branches/${slug}/gallery`, "page");
    urls.push(`/branches/${slug}`);
  }
  void submitPublicUrlsToIndexNow(urls);
}

function toBranchDto(row: {
  id: string;
  kind: string;
  geoId: string | null;
  nameAr: string;
  nameEn: string | null;
  regionId: string;
  provinceId: string | null;
  latitude: number;
  longitude: number;
  active: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    kind: row.kind,
    geoId: row.geoId,
    nameAr: row.nameAr,
    nameEn: row.nameEn,
    regionId: row.regionId,
    provinceId: row.provinceId,
    latitude: row.latitude,
    longitude: row.longitude,
    active: row.active,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listAdminBranchesService(
  actor: BranchActor | null | undefined,
  params?: {
    search?: string;
    regionId?: string;
    cursor?: string | null;
    limit?: number;
  },
) {
  assertBranchPermission(actor);

  const search = params?.search?.trim().slice(0, 120) || "";
  const regionId = params?.regionId?.trim() || "all";
  if (
    regionId !== "all" &&
    !MOROCCAN_REGIONS.some((region) => region.id === regionId)
  ) {
    throw new ApiError(400, "UNKNOWN_REGION", "Unknown region");
  }

  const limit = Math.min(Math.max(Math.trunc(params?.limit ?? 20), 1), 50);
  const cursor = params?.cursor?.trim() || null;

  const where = {
    ...(regionId !== "all" ? { regionId } : {}),
    ...(search
      ? {
          OR: [
            { nameAr: { contains: search, mode: "insensitive" as const } },
            { nameEn: { contains: search, mode: "insensitive" as const } },
            { regionId: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.branch.count({ where }),
    prisma.branch.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: limit + 1,
    }),
  ]);

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  return {
    branches: pageRows.map(toBranchDto),
    total,
    nextCursor: hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null,
  };
}

export async function getAdminBranchByIdService(
  actor: BranchActor | null | undefined,
  id: string,
) {
  assertBranchPermission(actor);
  const row = await prisma.branch.findUnique({ where: { id } });
  if (!row) {
    throw new ApiError(404, "NOT_FOUND", "Branch not found");
  }
  return toBranchDto(row);
}

export async function createAdminBranchService(
  actor: BranchActor | null | undefined,
  input: unknown,
) {
  assertBranchPermission(actor);
  const parsed = branchInputSchema.parse(input);
  const { idempotencyKey, ...branch } = parsed;
  if (!idempotencyKey) {
    throw new ApiError(
      400,
      "IDEMPOTENCY_KEY_REQUIRED",
      "An idempotencyKey UUID is required",
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    const created = await createUniqueBranch(
      tx,
      branch,
      actor!.id,
      idempotencyKey,
    );
    if ("conflict" in created) return created;

    const row = created.branch;
    if (!created.replayed) {
      await logActivity({
        client: tx,
        required: true,
        actorId: actor!.id,
        actorName: actor!.name,
        actorEmail: actor!.email,
        actorRole: actor!.role,
        action: "BRANCH_CREATE",
        targetType: "Branch",
        targetId: row.id,
        targetName: row.nameEn ?? row.nameAr,
        details: { kind: row.kind, geoId: row.geoId, regionId: row.regionId },
      });
    }
    return { branch: row, replayed: created.replayed };
  });

  if ("conflict" in result) {
    throw new BranchConflictError({
      type: result.conflict.type,
      id: result.conflict.branch.id,
      nameAr: result.conflict.branch.nameAr,
      nameEn: result.conflict.branch.nameEn,
      distanceKm: result.conflict.distanceKm,
    });
  }

  refreshBranchViews();
  return {
    branch: toBranchDto(result.branch),
    replayed: result.replayed,
  };
}

const partialBranchSchema = z
  .object({
    kind: z.enum(["CITY", "CUSTOM"]).optional(),
    geoId: z.string().trim().min(1).nullable().optional().or(z.literal("")),
    nameAr: z.string().trim().min(2).max(80).optional(),
    nameEn: z.string().trim().max(80).nullable().optional(),
    regionId: z.string().trim().min(1).optional(),
    latitude: z.number().finite().optional(),
    longitude: z.number().finite().optional(),
    active: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "At least one field is required");

export async function updateAdminBranchService(
  actor: BranchActor | null | undefined,
  id: string,
  input: unknown,
) {
  assertBranchPermission(actor);
  const existing = await prisma.branch.findUnique({ where: { id } });
  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Branch not found");
  }

  const patch = partialBranchSchema.parse(input);
  const onlyActiveToggle =
    Object.keys(patch).length === 1 && typeof patch.active === "boolean";

  if (onlyActiveToggle) {
    const row = await prisma.$transaction(async (tx) => {
      const updated = await tx.branch.update({
        where: { id },
        data: { active: patch.active },
      });
      await logActivity({
        client: tx,
        required: true,
        actorId: actor!.id,
        actorName: actor!.name,
        actorEmail: actor!.email,
        actorRole: actor!.role,
        action: "BRANCH_TOGGLE",
        targetType: "Branch",
        targetId: updated.id,
        targetName: updated.nameEn ?? updated.nameAr,
        details: { active: patch.active },
      });
      return updated;
    });
    refreshBranchViews();
    return toBranchDto(row);
  }

  const merged = branchInputSchema.parse({
    kind: patch.kind ?? existing.kind,
    geoId: patch.geoId !== undefined ? patch.geoId : existing.geoId,
    nameAr: patch.nameAr ?? existing.nameAr,
    nameEn: patch.nameEn !== undefined ? patch.nameEn : existing.nameEn,
    regionId: patch.regionId ?? existing.regionId,
    latitude: patch.latitude ?? existing.latitude,
    longitude: patch.longitude ?? existing.longitude,
    active: patch.active ?? existing.active,
    sortOrder: patch.sortOrder ?? existing.sortOrder,
  });

  const result = await prisma.$transaction(async (tx) => {
    const conflict = await findUniqueBranchConflict(tx, merged, id);
    if (conflict) return { conflict };

    const row = await tx.branch.update({
      where: { id },
      data: {
        kind: merged.kind,
        geoId: merged.geoId,
        nameAr: merged.nameAr,
        nameEn: merged.nameEn,
        regionId: merged.regionId,
        provinceId: merged.provinceId,
        latitude: merged.latitude,
        longitude: merged.longitude,
        active: merged.active,
        sortOrder: merged.sortOrder,
        nameArKey: normalizeBranchNameKey(merged.nameAr),
        nameEnKey: merged.nameEn ? normalizeBranchNameKey(merged.nameEn) : null,
      },
    });
    await logActivity({
      client: tx,
      required: true,
      actorId: actor!.id,
      actorName: actor!.name,
      actorEmail: actor!.email,
      actorRole: actor!.role,
      action: "BRANCH_UPDATE",
      targetType: "Branch",
      targetId: row.id,
      targetName: row.nameEn ?? row.nameAr,
      details: { kind: row.kind, geoId: row.geoId, regionId: row.regionId },
    });
    return { branch: row };
  });

  if ("conflict" in result && result.conflict) {
    throw new BranchConflictError({
      type: result.conflict.type,
      id: result.conflict.branch.id,
      nameAr: result.conflict.branch.nameAr,
      nameEn: result.conflict.branch.nameEn,
      distanceKm: result.conflict.distanceKm,
    });
  }

  refreshBranchViews();
  return toBranchDto(result.branch);
}

export async function deleteAdminBranchService(
  actor: BranchActor | null | undefined,
  id: string,
) {
  assertBranchPermission(actor);
  const existing = await prisma.branch.findUnique({ where: { id } });
  if (!existing) {
    throw new ApiError(404, "NOT_FOUND", "Branch not found");
  }

  const photoCount = await prisma.galleryPhoto.count({ where: { branchId: id } });
  if (photoCount > 0) {
    throw new ApiError(
      409,
      "BRANCH_HAS_PHOTOS",
      "Cannot delete a branch that still has gallery photos attached. Move or remove its photos first.",
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.branch.delete({ where: { id } });
    await logActivity({
      client: tx,
      required: true,
      actorId: actor!.id,
      actorName: actor!.name,
      actorEmail: actor!.email,
      actorRole: actor!.role,
      action: "BRANCH_DELETE",
      targetType: "Branch",
      targetId: existing.id,
      targetName: existing.nameEn ?? existing.nameAr,
      details: {
        kind: existing.kind,
        geoId: existing.geoId,
        regionId: existing.regionId,
      },
    });
  });

  refreshBranchViews();
  return { deleted: true, id };
}

function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r;
  const dLon = (lon2 - lon1) * r;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function suggestMoroccoRegionService(
  actor: BranchActor | null | undefined,
  latitude: number,
  longitude: number,
) {
  assertBranchPermission(actor);
  if (!isWithinMoroccoBounds(latitude, longitude)) {
    throw new ApiError(
      400,
      "OUT_OF_BOUNDS",
      "Coordinates must be inside Morocco",
    );
  }

  const inference = inferRegionFromCoordinate(latitude, longitude);
  if (!inference) {
    throw new ApiError(400, "REGION_UNAVAILABLE", "Unable to suggest region");
  }

  const nearestByRegion = new Map<
    string,
    { regionId: string; minDistanceKm: number; sampleCityIds: string[] }
  >();
  for (const city of MOROCCAN_CITIES) {
    const dist = haversineKm(latitude, longitude, city.latitude, city.longitude);
    const prev = nearestByRegion.get(city.regionId);
    if (!prev) {
      nearestByRegion.set(city.regionId, {
        regionId: city.regionId,
        minDistanceKm: dist,
        sampleCityIds: [city.id],
      });
    } else {
      if (dist < prev.minDistanceKm) prev.minDistanceKm = dist;
      if (prev.sampleCityIds.length < 3) prev.sampleCityIds.push(city.id);
    }
  }

  const alternatives = [...nearestByRegion.values()]
    .filter((entry) => entry.regionId !== inference.regionId)
    .sort((a, b) => a.minDistanceKm - b.minDistanceKm)
    .slice(0, 3)
    .map((entry) => ({
      regionId: entry.regionId,
      region: MOROCCAN_REGIONS.find((r) => r.id === entry.regionId) ?? null,
      nearestDistanceKm: Math.round(entry.minDistanceKm * 10) / 10,
    }));

  return {
    regionId: inference.regionId,
    region: MOROCCAN_REGIONS.find((r) => r.id === inference.regionId) ?? null,
    confidence: Math.round(inference.confidence * 1000) / 1000,
    confidenceLevel: confidenceLevel(inference.confidence),
    nearestCityIds: inference.nearestCityIds,
    alternatives,
  };
}
