import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import { getSignedChatAttachmentUrlForUser } from "@/lib/chat/attachments";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, {
      requireChatEnabled: true,
      requireChatTerms: true,
    });

    const { id } = await context.params;
    if (!id || id.length > 64) {
      throw new ApiError(404, "NOT_FOUND", "Attachment not found");
    }

    const { searchParams } = new URL(request.url);
    const rawVariant = searchParams.get("variant");
    const variant = rawVariant === "thumb" ? "thumb" : "full";

    const result = await getSignedChatAttachmentUrlForUser({
      userId: actor.id,
      attachmentId: id,
      variant,
    });

    return jsonOk(result);
  });
}
