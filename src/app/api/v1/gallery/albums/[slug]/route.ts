import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk } from "@/lib/api/v1/errors";
import { getOptionalApiActor } from "@/lib/api/v1/guard";
import { can } from "@/lib/permissions";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIpFromRequest } from "@/lib/request-ip";
import { getAlbumBySlug } from "@/lib/services/albums";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  return withV1(request, async () => {
    const ip = getClientIpFromRequest(request);
    const rate = await checkRateLimit(`v1_gallery_album_detail:${ip}`, 120, 60);
    if (!rate.allowed) {
      throw new ApiError(429, "RATE_LIMITED", "Too many requests", {
        headers: { "Retry-After": String(rate.retryAfter ?? 60) },
      });
    }

    const { slug } = await context.params;
    const url = new URL(request.url);
    const cursor = url.searchParams.get("cursor");
    const rawLimit = Number(url.searchParams.get("limit") ?? "60");
    const limit = Number.isFinite(rawLimit)
      ? Math.min(60, Math.max(1, Math.trunc(rawLimit)))
      : 60;

    const wantDrafts = url.searchParams.get("includeDrafts") === "true";
    const actor = wantDrafts ? await getOptionalApiActor(request) : null;
    const includeDrafts = Boolean(wantDrafts && actor && can(actor.role, "albums:manage"));

    try {
      const result = await getAlbumBySlug({
        slug,
        actor,
        includeDrafts,
        cursor,
        limit,
      });

      if (!result) {
        throw new ApiError(404, "NOT_FOUND", "Album not found");
      }

      return jsonOk(
        {
          album: result.album,
          photos: result.photos,
          nextCursor: result.nextCursor,
          hasMore: result.hasMore,
        },
        {
          cacheControl: includeDrafts
            ? "no-store"
            : "public, s-maxage=60, stale-while-revalidate=300",
        },
      );
    } catch (err) {
      if (err instanceof Error && err.message === "INVALID_CURSOR") {
        throw new ApiError(400, "INVALID_CURSOR", "Invalid pagination cursor");
      }
      throw err;
    }
  });
}
