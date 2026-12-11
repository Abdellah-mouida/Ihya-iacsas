import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk, parseJsonBody } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import {
  deletePushTokenSchema,
  registerPushDevice,
  registerPushTokenSchema,
  unregisterPushDevice,
} from "@/lib/push-tokens";
import { checkRateLimit } from "@/lib/rate-limit";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function POST(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request);

    const rl = await checkRateLimit(`push_token_reg:${actor.id}`, 30, 15 * 60);
    if (!rl.allowed) {
      throw new ApiError(
        429,
        "RATE_LIMITED",
        "Too many push token updates. Please try again later.",
        { headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const body = await parseJsonBody(request, registerPushTokenSchema);
    const device = await registerPushDevice({
      userId: actor.id,
      apiSessionId: actor.sessionId,
      token: body.token,
      platform: body.platform,
      deviceId: body.deviceId,
      appVersion: body.appVersion,
      locale: body.locale,
    });

    return jsonOk({ device });
  });
}

export async function DELETE(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request);

    const rl = await checkRateLimit(`push_token_del:${actor.id}`, 30, 15 * 60);
    if (!rl.allowed) {
      throw new ApiError(
        429,
        "RATE_LIMITED",
        "Too many push token updates. Please try again later.",
        { headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const body = await parseJsonBody(request, deletePushTokenSchema);
    await unregisterPushDevice({
      userId: actor.id,
      token: body.token,
      deviceId: body.deviceId,
    });

    return jsonOk({ removed: true });
  });
}
