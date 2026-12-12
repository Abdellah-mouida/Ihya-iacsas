import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { jsonOk } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import { listAdminAuditLogsForActor } from "@/lib/services/admin-logs";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "audit:view" });
    const url = new URL(request.url);
    const query = url.searchParams.get("query") ?? undefined;
    const action = url.searchParams.get("action") ?? undefined;
    const from = url.searchParams.get("from") ?? undefined;
    const to = url.searchParams.get("to") ?? undefined;
    const cursor = url.searchParams.get("cursor");
    const rawLimit = Number(url.searchParams.get("limit") ?? "20");
    const limit = Number.isFinite(rawLimit) ? rawLimit : 20;

    const result = await listAdminAuditLogsForActor(actor, {
      query,
      action,
      from,
      to,
      cursor,
      limit,
    });
    return jsonOk(result);
  });
}
