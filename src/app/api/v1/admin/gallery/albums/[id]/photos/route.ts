import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, parseJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import { safeRevalidatePath, safeRevalidateTag } from "@/lib/cache";
import { PUBLIC_GALLERY_CACHE_TAG } from "@/lib/public-home-data";
import {
  setAlbumPhotosForActor,
  setAlbumPhotosSchema,
} from "@/lib/services/albums";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "albums:manage" });
    const { id } = await context.params;
    const body = await parseJsonBody(request, setAlbumPhotosSchema);

    try {
      const result = await setAlbumPhotosForActor(actor, id, body.photoIds);
      safeRevalidateTag(PUBLIC_GALLERY_CACHE_TAG);
      safeRevalidatePath("/gallery");
      safeRevalidatePath("/en/gallery");
      safeRevalidatePath("/admin/gallery");
      safeRevalidatePath(`/gallery/albums/${result.slug}`);
      return jsonOk({ albumId: id, ...result });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "ALBUM_NOT_FOUND") {
          throw new ApiError(404, "NOT_FOUND", "Album not found");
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
