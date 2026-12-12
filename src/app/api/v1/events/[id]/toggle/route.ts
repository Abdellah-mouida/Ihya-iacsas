import { z } from "zod";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { toEventDTO } from "@/lib/api/v1/dto";
import { ApiError, jsonOk, parseJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import { safeRevalidatePath, safeRevalidateTag } from "@/lib/cache";
import { eventsChannel } from "@/lib/chat/realtime/types";
import { submitPublicUrlsToIndexNow } from "@/lib/indexnow";
import { PUBLIC_EVENTS_CACHE_TAG } from "@/lib/public-home-data";
import { publishChange } from "@/lib/realtime/publish";
import { toggleEventStatusForActor } from "@/lib/services/events";

const toggleSchema = z.object({
  field: z.enum(["isNew", "bookingOpen"]),
  value: z.boolean(),
});

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "events:update" });
    const { id } = await context.params;
    const body = await parseJsonBody(request, toggleSchema);

    const result = await toggleEventStatusForActor(
      actor,
      id,
      body.field,
      body.value,
    );
    if (!result.success) {
      throw new ApiError(result.status, "NOT_FOUND", result.error);
    }

    safeRevalidateTag(PUBLIC_EVENTS_CACHE_TAG);
    safeRevalidatePath("/");
    safeRevalidatePath("/en");
    safeRevalidatePath("/events");
    safeRevalidatePath("/en/events");
    safeRevalidatePath("/admin");
    safeRevalidatePath("/admin/events");
    void submitPublicUrlsToIndexNow(["/", "/events"]);

    await publishChange([eventsChannel()], {
      type: "events.changed",
      eventId: result.event.id,
      action: "updated",
    });

    return jsonOk({ event: toEventDTO(result.event) });
  });
}
