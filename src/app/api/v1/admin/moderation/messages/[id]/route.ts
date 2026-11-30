import { z } from "zod";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, parseOptionalJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import { moderateDeletePublicMessage } from "@/lib/chat/moderation";

const deleteBodySchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "chat:moderate" });
    if (actor.role !== "ADMIN" && actor.role !== "MODERATOR") {
      throw new ApiError(403, "FORBIDDEN", "Insufficient permissions");
    }
    const { id } = await context.params;
    if (!id || id.length > 64) {
      throw new ApiError(404, "NOT_FOUND", "Message not found");
    }

    const parsed = await parseOptionalJsonBody(request, deleteBodySchema);
    const reason = parsed?.reason;

    const deleted = await moderateDeletePublicMessage({
      messageId: id,
      actor: {
        id: actor.id,
        name: actor.name,
        email: actor.email,
        role: actor.role,
      },
      reason,
    });
    return jsonOk({ deleted });
  });
}
