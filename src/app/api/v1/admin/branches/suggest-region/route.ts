import { z } from "zod";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { jsonOk, parseJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import { suggestMoroccoRegionService } from "@/lib/services/branches";

const suggestSchema = z.object({
  latitude: z.number().finite(),
  longitude: z.number().finite(),
});

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function POST(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "branches:manage" });
    const body = await parseJsonBody(request, suggestSchema);
    const suggestion = suggestMoroccoRegionService(
      actor,
      body.latitude,
      body.longitude,
    );
    return jsonOk(suggestion);
  });
}
