import { z } from "zod";
import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, parseOptionalJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import {
  deleteOrAnonymizeUserForActor,
  getAdminUserDetailForActor,
} from "@/lib/services/users";

const deleteSchema = z.object({
  action: z.enum(["delete", "anonymize"]).default("delete"),
  reason: z.string().max(300).optional(),
});

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "users:view" });
    const { id } = await context.params;
    const user = await getAdminUserDetailForActor(actor, id);
    if (!user) {
      throw new ApiError(404, "NOT_FOUND", "User not found");
    }
    return jsonOk({ user });
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, { permission: "users:delete" });
    const { id } = await context.params;

    const parsed = await parseOptionalJsonBody(request, deleteSchema);
    const action: "delete" | "anonymize" = parsed?.action ?? "delete";
    const reason = parsed?.reason;

    try {
      await deleteOrAnonymizeUserForActor(actor, {
        userId: id,
        action,
        reason,
      });
      return jsonOk({ success: true, id, action });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "User not found.") {
        throw new ApiError(404, "NOT_FOUND", msg);
      }
      if (
        msg === "You cannot delete or anonymize your own account." ||
        msg === "Cannot remove the only remaining administrator."
      ) {
        throw new ApiError(400, "USER_DELETE_REJECTED", msg);
      }
      throw new ApiError(500, "INTERNAL_ERROR", "Failed to remove user");
    }
  });
}
