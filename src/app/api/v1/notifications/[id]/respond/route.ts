import { z } from "zod";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { jsonOk, parseJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import { respondToFriendRequestNotificationForActor } from "@/lib/services/notifications";

const respondBodySchema = z.object({
  decision: z.enum(["accept", "decline"]),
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
    const body = await parseJsonBody(request, respondBodySchema);

    const result = await respondToFriendRequestNotificationForActor({
      actorId: actor.id,
      notificationId: id,
      decision: body.decision,
    });

    return jsonOk(result);
  });
}
