import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, parsePagination } from "@/lib/api/v1/errors";
import { getOptionalApiActor } from "@/lib/api/v1/guard";
import { can } from "@/lib/permissions";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIpFromRequest } from "@/lib/request-ip";
import { listAlbums } from "@/lib/services/albums";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  return withV1(request, async () => {
    const ip = getClientIpFromRequest(request);
    const rate = await checkRateLimit(`v1_gallery_albums:${ip}`, 120, 60);
    if (!rate.allowed) {
      throw new ApiError(429, "RATE_LIMITED", "Too many requests", {
        headers: { "Retry-After": String(rate.retryAfter ?? 60) },
      });
    }

    const url = new URL(request.url);
    const { page, limit, skip } = parsePagination(url, {
      defaultLimit: 24,
      maxLimit: 60,
    });
    const wantDrafts = url.searchParams.get("includeDrafts") === "true";
    const actor = wantDrafts ? await getOptionalApiActor(request) : null;
    const includeDrafts = Boolean(wantDrafts && actor && can(actor.role, "albums:manage"));

    const result = await listAlbums({
      actor,
      includeDrafts,
      skip,
      take: limit,
    });

    return jsonOk(
      {
        albums: result.albums,
        pagination: {
          page,
          limit,
          total: result.total,
          hasMore: result.hasMore,
        },
      },
      {
        cacheControl: includeDrafts
          ? "no-store"
          : "public, s-maxage=60, stale-while-revalidate=300",
      },
    );
  });
}
