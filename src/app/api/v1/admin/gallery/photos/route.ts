import { z } from "zod";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, parseJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import {
  createGalleryPhotoService,
  listAdminGalleryPhotosService,
} from "@/lib/services/gallery-carousel";
import { MAX_ADMIN_IMAGE_BYTES } from "@/lib/services/media-upload";

const optionalTrimmed = (max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() || null : v ?? null),
    z.string().max(max).nullable().optional(),
  );

const createPhotoJsonSchema = z.object({
  titleAr: optionalTrimmed(160),
  titleEn: optionalTrimmed(160),
  captionAr: z.string().trim().min(1).max(500),
  captionEn: z.string().trim().min(1).max(500),
  altAr: optionalTrimmed(240),
  altEn: optionalTrimmed(240),
  category: optionalTrimmed(80),
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
  published: z.boolean().optional(),
  branchId: optionalTrimmed(128),
  cloudinaryPublicId: optionalTrimmed(300),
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
    const branchId = url.searchParams.get("branchId") ?? undefined;
    const rawLimit = Number(url.searchParams.get("limit") ?? "30");
    const limit = Number.isFinite(rawLimit) ? rawLimit : 30;

    const result = await listAdminGalleryPhotosService(actor, {
      cursor,
      q,
      branchId,
      limit,
    });
    return jsonOk(result);
  });
}

function getOptionalFormText(formData: FormData, key: string): string | null {
  const val = formData.get(key);
  return typeof val === "string" ? val.trim() || null : null;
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
      const imageUrl = getOptionalFormText(formData, "imageUrl");
      const captionAr = formData.get("captionAr");
      const captionEn = formData.get("captionEn");
      const sortRaw = getOptionalFormText(formData, "sortOrder");
      const publishedRaw = getOptionalFormText(formData, "published");
      const overwriteRaw = getOptionalFormText(formData, "overwrite");

      const photo = await createGalleryPhotoService(actor, {
        file: file instanceof File ? file : null,
        imageUrl,
        titleAr: getOptionalFormText(formData, "titleAr"),
        titleEn: getOptionalFormText(formData, "titleEn"),
        captionAr: typeof captionAr === "string" ? captionAr : "",
        captionEn: typeof captionEn === "string" ? captionEn : "",
        altAr: getOptionalFormText(formData, "altAr"),
        altEn: getOptionalFormText(formData, "altEn"),
        category: getOptionalFormText(formData, "category"),
        sortOrder: sortRaw !== null ? Number(sortRaw) : undefined,
        published: publishedRaw !== null ? publishedRaw === "true" || publishedRaw === "1" : undefined,
        branchId: getOptionalFormText(formData, "branchId"),
        cloudinaryPublicId: getOptionalFormText(formData, "publicId") ?? getOptionalFormText(formData, "cloudinaryPublicId"),
        overwrite: overwriteRaw === "true" || overwriteRaw === "1",
      });
      return jsonOk({ photo }, { status: 201 });
    }

    const body = await parseJsonBody(request, createPhotoJsonSchema);
    const photo = await createGalleryPhotoService(actor, body);
    return jsonOk({ photo }, { status: 201 });
  });
}
