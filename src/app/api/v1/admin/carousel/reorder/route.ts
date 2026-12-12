import { z } from "zod";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { jsonOk, parseJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import { reorderCarouselPostsService } from "@/lib/services/gallery-carousel";

const reorderSchema = z.object({
  ids: z.array(z.string().trim().min(1).max(64)).min(1).max(100),
});

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function POST(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "carousel:manage" });
    const body = await parseJsonBody(request, reorderSchema);
    const posts = await reorderCarouselPostsService(actor, body.ids);
    return jsonOk({ posts });
  });
}
