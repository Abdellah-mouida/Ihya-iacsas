import { z } from "zod";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, parseJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import {
  deleteGalleryPhotoService,
  updateGalleryPhotoService,
} from "@/lib/services/gallery-carousel";
import { MAX_ADMIN_IMAGE_BYTES } from "@/lib/services/media-upload";

const updatePhotoJsonSchema = z
  .object({
    captionAr: z.string().trim().min(1).max(500).optional(),
    captionEn: z.string().trim().min(1).max(500).optional(),
    imageUrl: z.string().trim().min(1).max(2000).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "At least one field is required");

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "gallery:manage" });
    if (actor.role !== "ADMIN") {
      throw new ApiError(403, "FORBIDDEN", "Only administrators can modify gallery photos");
    }
    const { id } = await context.params;
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const contentLength = Number(request.headers.get("content-length") ?? "0");
      if (
        Number.isFinite(contentLength) &&
        contentLength > MAX_ADMIN_IMAGE_BYTES + 256 * 1024
      ) {
        throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Image exceeds 8MB limit");
      }
      const formData = await request.formData();
      const file = formData.get("file");
      const imageUrl = formData.get("imageUrl");
      const captionAr = formData.get("captionAr");
      const captionEn = formData.get("captionEn");

      const photo = await updateGalleryPhotoService(actor, id, {
        file: file instanceof File ? file : null,
        imageUrl: typeof imageUrl === "string" ? imageUrl : null,
        captionAr: typeof captionAr === "string" ? captionAr : undefined,
        captionEn: typeof captionEn === "string" ? captionEn : undefined,
      });
      return jsonOk({ photo });
    }

    const body = await parseJsonBody(request, updatePhotoJsonSchema);
    const photo = await updateGalleryPhotoService(actor, id, body);
    return jsonOk({ photo });
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "gallery:manage" });
    if (actor.role !== "ADMIN") {
      throw new ApiError(403, "FORBIDDEN", "Only administrators can delete gallery photos");
    }
    const { id } = await context.params;
    const result = await deleteGalleryPhotoService(actor, id);
    return jsonOk(result);
  });
}
