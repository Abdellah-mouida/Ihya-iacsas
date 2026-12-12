import { Prisma } from "@prisma/client";
import { z } from "zod";
import { ApiError } from "@/lib/api/v1/errors";
import {
  acceptFriendRequest,
  canonicalPairKey,
  ChatServiceError,
  declineFriendRequest,
} from "@/lib/chat/friends";
import { isChatEnabled } from "@/lib/chat/guards";
import { userChannel } from "@/lib/chat/realtime/types";
import { notify, toNotificationDTO } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { publishChange } from "@/lib/realtime/publish";

const respondSchema = z.object({
  notificationId: z.string().trim().min(1).max(64),
  decision: z.enum(["accept", "decline"]),
});

export async function respondToFriendRequestNotificationForActor(params: {
  actorId: string;
  notificationId: string;
  decision: "accept" | "decline";
}) {
  const parsed = respondSchema.safeParse({
    notificationId: params.notificationId,
    decision: params.decision,
  });
  if (!parsed.success) {
    throw new ApiError(400, "VALIDATION_ERROR", "Invalid request");
  }

  const [chatEnabled, actor] = await Promise.all([
    isChatEnabled(),
    prisma.user.findUnique({
      where: { id: params.actorId },
      select: {
        id: true,
        name: true,
        emailVerified: true,
        mustChangePassword: true,
        onboardingCompletedAt: true,
        chatBannedAt: true,
      },
    }),
  ]);

  if (
    !chatEnabled ||
    !actor ||
    !actor.emailVerified ||
    actor.mustChangePassword ||
    !actor.onboardingCompletedAt ||
    actor.chatBannedAt
  ) {
    throw new ApiError(403, "FORBIDDEN", "Chat access is unavailable");
  }

  const { allowed, retryAfter } = await checkRateLimit(
    `notif-friend-respond:${actor.id}`,
    30,
    60,
  );
  if (!allowed) {
    throw new ApiError(429, "RATE_LIMITED", "Too many requests", {
      headers: { "Retry-After": String(retryAfter ?? 60) },
    });
  }

  const existing = await prisma.notification.findFirst({
    where: { id: parsed.data.notificationId, userId: actor.id },
  });
  if (!existing || existing.type !== "FRIEND_REQUEST_RECEIVED") {
    throw new ApiError(404, "NOT_FOUND", "Notification not found");
  }

  const rawData =
    existing.data &&
    typeof existing.data === "object" &&
    !Array.isArray(existing.data)
      ? (existing.data as Record<string, unknown>)
      : {};
  const requesterId =
    typeof rawData.actorId === "string" ? rawData.actorId.trim() : "";
  if (!requesterId || requesterId === actor.id) {
    throw new ApiError(
      400,
      "INVALID_NOTIFICATION",
      "Invalid friend request notification",
    );
  }

  const pairKey = canonicalPairKey(actor.id, requesterId);
  const friendship = await prisma.friendship.findUnique({
    where: { pairKey },
    select: { status: true, requesterId: true, addresseeId: true },
  });
  if (!friendship) {
    throw new ApiError(
      409,
      "REQUEST_NOT_PENDING",
      "Friend request is no longer pending",
    );
  }

  let nextState: "ACCEPTED" | "DECLINED";
  let transitioned = false;

  if (friendship.status === "ACCEPTED" || friendship.status === "DECLINED") {
    nextState = friendship.status;
  } else if (
    friendship.status === "PENDING" &&
    friendship.requesterId === requesterId &&
    friendship.addresseeId === actor.id
  ) {
    try {
      if (parsed.data.decision === "accept") {
        await acceptFriendRequest(actor.id, requesterId);
        nextState = "ACCEPTED";
      } else {
        await declineFriendRequest(actor.id, requesterId);
        nextState = "DECLINED";
      }
      transitioned = true;
    } catch (err) {
      if (err instanceof ChatServiceError) {
        throw new ApiError(err.status, err.code, err.message);
      }
      throw err;
    }
  } else {
    throw new ApiError(
      409,
      "REQUEST_NOT_PENDING",
      "Friend request is no longer pending",
    );
  }

  const updated = await prisma.notification.update({
    where: { id: existing.id },
    data: {
      readAt: existing.readAt ?? new Date(),
      data: {
        ...rawData,
        requestState: nextState,
      } as Prisma.InputJsonValue,
    },
  });

  const unreadCount = await prisma.notification.count({
    where: { userId: actor.id, readAt: null },
  });

  const channels = [userChannel(requesterId), userChannel(actor.id)];
  await Promise.all([
    publishChange([userChannel(actor.id)], {
      type: "notifications.changed",
      action: "read",
      notificationId: existing.id,
      unreadCount,
    }),
    ...(transitioned
      ? [
          publishChange(channels, {
            type: "friend.changed",
            kind: nextState === "ACCEPTED" ? "accepted" : "declined",
            actorId: actor.id,
          }),
          publishChange(channels, { type: "unread.sync" }),
        ]
      : []),
  ]);

  if (transitioned && nextState === "ACCEPTED") {
    await notify(requesterId, "FRIEND_REQUEST_ACCEPTED", {
      params: { actorName: actor.name ?? "" },
      data: { actorId: actor.id },
      dedupeKey: `friend-accept:${actor.id}:${requesterId}`,
    });
  }

  return {
    state: nextState,
    notification: toNotificationDTO(updated),
    unreadCount,
  };
}
