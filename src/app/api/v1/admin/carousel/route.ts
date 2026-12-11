import { z } from "zod";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, parseJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import {
  createCarouselPostService,
  listAdminCarouselPostsService,
} from "@/lib/services/gallery-carousel";
import { MAX_ADMIN_IMAGE_BYTES } from "@/lib/services/media-upload";

const createCarouselJsonSchema = z.object({
  imageUrl: z.string().trim().min(1).max(2000),
  order: z.number().int().min(0).max(10_000).optional(),
  active: z.boolean().optional(),
});

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "carousel:manage" });
    const posts = await listAdminCarouselPostsService(actor);
    return jsonOk({ posts });
  });
}

export async function POST(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "carousel:manage" });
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
      const rawOrder = formData.get("order");
      const rawActive = formData.get("active");

      const order =
        typeof rawOrder === "string" && rawOrder.trim() !== ""
          ? Number.parseInt(rawOrder.trim(), 10)
          : undefined;
      const active =
        typeof rawActive === "string"
          ? rawActive === "true" || rawActive === "on"
          : undefined;

      const post = await createCarouselPostService(actor, {
        file: file instanceof File ? file : null,
        imageUrl: typeof imageUrl === "string" ? imageUrl : null,
        order,
        active,
      });
      return jsonOk({ post }, { status: 201 });
    }

    const body = await parseJsonBody(request, createCarouselJsonSchema);
    const post = await createCarouselPostService(actor, body);
    return jsonOk({ post }, { status: 201 });
  });
}
