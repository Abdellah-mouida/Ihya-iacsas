import { NextResponse } from "next/server";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { jsonOk, readJsonTextWithLimit } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import {
  BranchConflictError,
  createAdminBranchService,
  listAdminBranchesService,
} from "@/lib/services/branches";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "branches:manage" });
    const url = new URL(request.url);
    const search = url.searchParams.get("search") ?? undefined;
    const regionId = url.searchParams.get("regionId") ?? undefined;
    const cursor = url.searchParams.get("cursor");
    const rawLimit = Number(url.searchParams.get("limit") ?? "20");
    const limit = Number.isFinite(rawLimit) ? rawLimit : 20;

    const result = await listAdminBranchesService(actor, {
      search,
      regionId,
      cursor,
      limit,
    });
    return jsonOk(result);
  });
}

export async function POST(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "branches:manage" });
    const rawText = await readJsonTextWithLimit(request);
    let body: unknown;
    try {
      body = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        { error: { code: "INVALID_JSON", message: "Request body must be valid JSON" } },
        { status: 400 },
      );
    }

    try {
      const result = await createAdminBranchService(actor, body);
      return jsonOk(result, { status: result.replayed ? 200 : 201 });
    } catch (err) {
      if (err instanceof BranchConflictError) {
        return NextResponse.json(
          {
            error: { code: "BRANCH_CONFLICT", message: err.message },
            conflict: err.conflict,
          },
          { status: 409, headers: { "Cache-Control": "no-store, max-age=0" } },
        );
      }
      throw err;
    }
  });
}
