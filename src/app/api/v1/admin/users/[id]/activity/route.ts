import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { jsonOk } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import { getUserAuditLogsForActor } from "@/lib/services/admin-logs";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "audit:view" });
    const { id } = await context.params;
    const url = new URL(request.url);
    const action = url.searchParams.get("action") ?? undefined;
    const cursor = url.searchParams.get("cursor");
    const rawLimit = Number(url.searchParams.get("limit") ?? "20");
    const limit = Number.isFinite(rawLimit) ? rawLimit : 20;

    const result = await getUserAuditLogsForActor(actor, id, {
      action,
      cursor,
      limit,
    });
    return jsonOk(result);
  });
}
