import { z } from "zod";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, parseJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import {
  createGalleryPhotoService,
  listAdminGalleryPhotosService,
} from "@/lib/services/gallery-carousel";
import { MAX_ADMIN_IMAGE_BYTES } from "@/lib/services/media-upload";

const createPhotoJsonSchema = z.object({
  captionAr: z.string().trim().min(1).max(500),
  captionEn: z.string().trim().min(1).max(500),
  imageUrl: z.string().trim().min(1).max(2000),
});

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "gallery:manage" });
    const url = new URL(request.url);
    const cursor = url.searchParams.get("cursor");
    const q = url.searchParams.get("q") ?? undefined;
    const rawLimit = Number(url.searchParams.get("limit") ?? "30");
    const limit = Number.isFinite(rawLimit) ? rawLimit : 30;

    const result = await listAdminGalleryPhotosService(actor, {
      cursor,
      q,
      limit,
    });
    return jsonOk(result);
  });
}

export async function POST(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "gallery:manage" });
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

      const photo = await createGalleryPhotoService(actor, {
        file: file instanceof File ? file : null,
        imageUrl: typeof imageUrl === "string" ? imageUrl : null,
        captionAr: typeof captionAr === "string" ? captionAr : "",
        captionEn: typeof captionEn === "string" ? captionEn : "",
      });
      return jsonOk({ photo }, { status: 201 });
    }

    const body = await parseJsonBody(request, createPhotoJsonSchema);
    const photo = await createGalleryPhotoService(actor, body);
    return jsonOk({ photo }, { status: 201 });
  });
}
