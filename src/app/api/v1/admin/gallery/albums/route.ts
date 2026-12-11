import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, parseJsonBody, parsePagination } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import { safeRevalidatePath, safeRevalidateTag } from "@/lib/cache";
import { submitPublicUrlsToIndexNow } from "@/lib/indexnow";
import { PUBLIC_GALLERY_CACHE_TAG } from "@/lib/public-home-data";
import {
  createAlbumForActor,
  createAlbumSchema,
  listAlbums,
} from "@/lib/services/albums";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "albums:manage" });
    const url = new URL(request.url);
    const { page, limit, skip } = parsePagination(url, {
      defaultLimit: 30,
      maxLimit: 60,
    });

    const res = await listAlbums({
      actor,
      includeDrafts: true,
      skip,
      take: limit,
    });
    return jsonOk({
      albums: res.albums,
      pagination: {
        page,
        limit,
        total: res.total,
        hasMore: res.hasMore,
      },
    });
  });
}

export async function POST(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "albums:manage" });
    const body = await parseJsonBody(request, createAlbumSchema);

    try {
      const album = await createAlbumForActor(actor, body);
      safeRevalidateTag(PUBLIC_GALLERY_CACHE_TAG);
      safeRevalidatePath("/gallery");
      safeRevalidatePath("/en/gallery");
      safeRevalidatePath("/admin/gallery");
      safeRevalidatePath(`/gallery/albums/${album.slug}`);
      if (album.published) {
        void submitPublicUrlsToIndexNow(["/gallery", `/gallery/albums/${album.slug}`]);
      }
      return jsonOk({ album }, { status: 201 });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "COVER_PHOTO_NOT_FOUND") {
          throw new ApiError(404, "COVER_PHOTO_NOT_FOUND", "Cover photo not found");
        }
        if (err.message === "ONE_OR_MORE_PHOTOS_NOT_FOUND") {
          throw new ApiError(
            404,
            "PHOTO_NOT_FOUND",
            "One or more selected photos were not found",
          );
        }
      }
      throw err;
    }
  });
}
