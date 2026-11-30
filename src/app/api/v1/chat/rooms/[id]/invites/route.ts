import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, readJsonTextWithLimit } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import { createRoomInvite } from "@/lib/chat/rooms";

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
    let body: unknown;
    try {
      const rawText = await readJsonTextWithLimit(request);
      body = JSON.parse(rawText);
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(400, "INVALID_JSON", "Request body must be valid JSON");
    }
    const result = await createRoomInvite(actor.id, id, body as never);
    return jsonOk(result, { status: 201 });
  });
}
