import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, parsePagination } from "@/lib/api/v1/errors";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIpFromRequest } from "@/lib/request-ip";
import { listPublicGalleryPhotosByCursor } from "@/lib/services/albums";
import { listPublicGalleryPhotos } from "@/lib/services/content";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  return withV1(request, async () => {
    const ip = getClientIpFromRequest(request);
    const rate = await checkRateLimit(`v1_gallery:${ip}`, 120, 60);
    if (!rate.allowed) {
      throw new ApiError(429, "RATE_LIMITED", "Too many requests", {
        headers: { "Retry-After": String(rate.retryAfter ?? 60) },
      });
    }

    const url = new URL(request.url);
    const cursor = url.searchParams.get("cursor");
    const mode = url.searchParams.get("mode");
    const branchId = url.searchParams.get("branchId")?.trim() || null;

    if (cursor !== null || mode === "cursor") {
      const rawLimit = Number(url.searchParams.get("limit") ?? "60");
      const limit = Number.isFinite(rawLimit)
        ? Math.min(60, Math.max(1, Math.trunc(rawLimit)))
        : 60;
      try {
        const result = await listPublicGalleryPhotosByCursor({
          cursor,
          limit,
          branchId,
        });
        return jsonOk(
          {
            photos: result.photos,
            nextCursor: result.nextCursor,
            hasMore: result.hasMore,
            total: result.total,
          },
          { cacheControl: "public, s-maxage=60, stale-while-revalidate=300" },
        );
      } catch (err) {
        if (err instanceof Error && err.message === "INVALID_CURSOR") {
          throw new ApiError(400, "INVALID_CURSOR", "Invalid pagination cursor");
        }
        throw err;
      }
    }

    const { page, limit, skip } = parsePagination(url, {
      defaultLimit: 12,
      maxLimit: 48,
    });
    const result = await listPublicGalleryPhotos(skip, limit, { branchId });

    return jsonOk(
      {
        photos: result.photos,
        pagination: {
          page,
          limit,
          total: result.total,
          hasMore: result.hasMore,
        },
      },
      { cacheControl: "public, s-maxage=60, stale-while-revalidate=300" },
    );
  });
}
