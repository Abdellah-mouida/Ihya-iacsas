import { NextResponse } from "next/server";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { jsonOk, readJsonTextWithLimit } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import {
  BranchConflictError,
  deleteAdminBranchService,
  getAdminBranchByIdService,
  updateAdminBranchService,
} from "@/lib/services/branches";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "branches:manage" });
    const { id } = await context.params;
    const branch = await getAdminBranchByIdService(actor, id);
    return jsonOk({ branch });
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "branches:manage" });
    const { id } = await context.params;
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
      const branch = await updateAdminBranchService(actor, id, body);
      return jsonOk({ branch });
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

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "branches:manage" });
    const { id } = await context.params;
    const result = await deleteAdminBranchService(actor, id);
    return jsonOk(result);
  });
}
