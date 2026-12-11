import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, parseJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import { safeRevalidatePath, safeRevalidateTag } from "@/lib/cache";
import { submitPublicUrlsToIndexNow } from "@/lib/indexnow";
import { PUBLIC_GALLERY_CACHE_TAG } from "@/lib/public-home-data";
import {
  deleteAlbumForActor,
  getAdminAlbumDetailForActor,
  updateAlbumForActor,
  updateAlbumSchema,
} from "@/lib/services/albums";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "albums:manage" });
    const { id } = await context.params;
    const album = await getAdminAlbumDetailForActor(actor, id);
    if (!album) {
      throw new ApiError(404, "NOT_FOUND", "Album not found");
    }
    return jsonOk({ album });
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "albums:manage" });
    const { id } = await context.params;
    const body = await parseJsonBody(request, updateAlbumSchema);

    try {
      const { updated, previousSlug } = await updateAlbumForActor(actor, id, body);
      safeRevalidateTag(PUBLIC_GALLERY_CACHE_TAG);
      safeRevalidatePath("/gallery");
      safeRevalidatePath("/en/gallery");
      safeRevalidatePath("/admin/gallery");
      safeRevalidatePath(`/gallery/albums/${updated.slug}`);
      if (previousSlug !== updated.slug) {
        safeRevalidatePath(`/gallery/albums/${previousSlug}`);
      }
      if (updated.published) {
        void submitPublicUrlsToIndexNow([
          "/gallery",
          `/gallery/albums/${updated.slug}`,
        ]);
      }
      return jsonOk({ album: updated });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "ALBUM_NOT_FOUND") {
          throw new ApiError(404, "NOT_FOUND", "Album not found");
        }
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

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "albums:manage" });
    const { id } = await context.params;
    try {
      const deleted = await deleteAlbumForActor(actor, id);
      safeRevalidateTag(PUBLIC_GALLERY_CACHE_TAG);
      safeRevalidatePath("/gallery");
      safeRevalidatePath("/en/gallery");
      safeRevalidatePath("/admin/gallery");
      safeRevalidatePath(`/gallery/albums/${deleted.slug}`);
      return jsonOk({ deleted: true, id: deleted.id });
    } catch (err) {
      if (err instanceof Error && err.message === "ALBUM_NOT_FOUND") {
        throw new ApiError(404, "NOT_FOUND", "Album not found");
      }
      throw err;
    }
  });
}
