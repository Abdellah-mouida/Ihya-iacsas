import { z } from "zod";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, parseOptionalJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import { markConversationDelivered } from "@/lib/chat/messages";

const deliveredSchema = z.object({
  at: z.string().datetime().optional(),
});

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function POST(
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
      throw new ApiError(404, "NOT_FOUND", "Conversation not found");
    }

    const parsed = await parseOptionalJsonBody(request, deliveredSchema);
    const parsedAt = parsed?.at;

    const lastDeliveredAt = await markConversationDelivered({
      userId: actor.id,
      conversationId: id,
      at: parsedAt,
    });
    return jsonOk({
      ok: true,
      lastDeliveredAt: lastDeliveredAt.toISOString(),
    });
  });
}
