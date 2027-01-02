import { z } from "zod";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, parseJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import {
  deleteGalleryPhotoService,
  updateGalleryPhotoService,
} from "@/lib/services/gallery-carousel";
import { MAX_ADMIN_IMAGE_BYTES } from "@/lib/services/media-upload";

const optionalNullableText = (max: number) =>
  z.preprocess(
    (v) => (v === undefined ? undefined : typeof v === "string" ? v.trim() || null : v),
    z.string().max(max).nullable().optional(),
  );

const updatePhotoJsonSchema = z
  .object({
    titleAr: optionalNullableText(160),
    titleEn: optionalNullableText(160),
    captionAr: z.string().trim().min(1).max(500).optional(),
    captionEn: z.string().trim().min(1).max(500).optional(),
    altAr: optionalNullableText(240),
    altEn: optionalNullableText(240),
    category: optionalNullableText(80),
    sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
    published: z.boolean().optional(),
    branchId: optionalNullableText(128),
    imageUrl: z.string().trim().min(1).max(2000).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "At least one field is required");

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

function getPatchFormText(formData: FormData, key: string): string | null | undefined {
  if (!formData.has(key)) return undefined;
  const val = formData.get(key);
  return typeof val === "string" ? val.trim() || null : null;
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
      const sortRaw = getPatchFormText(formData, "sortOrder");
      const publishedRaw = getPatchFormText(formData, "published");

      const photo = await updateGalleryPhotoService(actor, id, {
        file: file instanceof File ? file : null,
        imageUrl: typeof imageUrl === "string" ? imageUrl : null,
        titleAr: getPatchFormText(formData, "titleAr"),
        titleEn: getPatchFormText(formData, "titleEn"),
        captionAr: typeof captionAr === "string" ? captionAr : undefined,
        captionEn: typeof captionEn === "string" ? captionEn : undefined,
        altAr: getPatchFormText(formData, "altAr"),
        altEn: getPatchFormText(formData, "altEn"),
        category: getPatchFormText(formData, "category"),
        sortOrder: sortRaw !== undefined && sortRaw !== null ? Number(sortRaw) : undefined,
        published:
          publishedRaw !== undefined && publishedRaw !== null
            ? publishedRaw === "true" || publishedRaw === "1"
            : undefined,
        branchId: getPatchFormText(formData, "branchId"),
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
