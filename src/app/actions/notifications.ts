"use server";

import { Prisma } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { isChatEnabled } from "@/lib/chat/guards";
import {
  acceptFriendRequest,
  canonicalPairKey,
  ChatServiceError,
  declineFriendRequest,
} from "@/lib/chat/friends";
import { userChannel } from "@/lib/chat/realtime/types";
import { notify, toNotificationDTO } from "@/lib/notifications";
import type { NotificationItemDTO } from "@/lib/notifications-shared";
import { publishChange } from "@/lib/realtime/publish";

const respondSchema = z.object({
  notificationId: z.string().trim().min(1).max(64),
  decision: z.enum(["accept", "decline"]),
});

export type FriendNotificationActionResult =
  | {
      success: true;
      state: "ACCEPTED" | "DECLINED";
      notification: NotificationItemDTO;
      unreadCount: number;
    }
  | {
      success: false;
      error: string;
    };

export async function respondToFriendRequestNotification(input: {
  notificationId: string;
  decision: "accept" | "decline";
}): Promise<FriendNotificationActionResult> {
  const parsed = respondSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Invalid request" };
  }

  const session = await auth();
  const actorId = session?.user?.id;
  if (!actorId) {
    return { success: false, error: "Unauthorized" };
  }

  const [chatEnabled, actor] = await Promise.all([
    isChatEnabled(),
    prisma.user.findUnique({
      where: { id: actorId },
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
    return { success: false, error: "Forbidden" };
  }

  const { allowed } = await checkRateLimit(`notif-friend-respond:${actorId}`, 30, 60);
  if (!allowed) {
    return { success: false, error: "Too many requests" };
  }

  const { notificationId, decision } = parsed.data;
  const existing = await prisma.notification.findFirst({
    where: { id: notificationId, userId: actorId },
  });
  if (!existing || existing.type !== "FRIEND_REQUEST_RECEIVED") {
    return { success: false, error: "Notification not found" };
  }

  const rawData =
    existing.data && typeof existing.data === "object" && !Array.isArray(existing.data)
      ? (existing.data as Record<string, unknown>)
      : {};
  const requesterId =
    typeof rawData.actorId === "string" ? rawData.actorId.trim() : "";
  if (!requesterId || requesterId === actorId) {
    return { success: false, error: "Invalid friend request notification" };
  }

  const pairKey = canonicalPairKey(actorId, requesterId);
  const friendship = await prisma.friendship.findUnique({
    where: { pairKey },
    select: { status: true, requesterId: true, addresseeId: true },
  });

  if (!friendship) {
    return { success: false, error: "Friend request is no longer pending" };
  }

  let nextState: "ACCEPTED" | "DECLINED";
  let transitioned = false;

  if (friendship.status === "ACCEPTED" || friendship.status === "DECLINED") {
    nextState = friendship.status;
  } else if (
    friendship.status === "PENDING" &&
    friendship.requesterId === requesterId &&
    friendship.addresseeId === actorId
  ) {
    try {
      if (decision === "accept") {
        await acceptFriendRequest(actorId, requesterId);
        nextState = "ACCEPTED";
      } else {
        await declineFriendRequest(actorId, requesterId);
        nextState = "DECLINED";
      }
      transitioned = true;
    } catch (err) {
      if (err instanceof ChatServiceError) {
        return { success: false, error: err.message };
      }
      return { success: false, error: "Failed to update friend request" };
    }
  } else {
    return { success: false, error: "Friend request is no longer pending" };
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
    where: { userId: actorId, readAt: null },
  });

  const channels = [userChannel(requesterId), userChannel(actorId)];
  await Promise.all([
    publishChange([userChannel(actorId)], {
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
            actorId,
          }),
          publishChange(channels, { type: "unread.sync" }),
        ]
      : []),
  ]);

  if (transitioned && nextState === "ACCEPTED") {
    await notify(requesterId, "FRIEND_REQUEST_ACCEPTED", {
      params: { actorName: actor.name ?? "" },
      data: { actorId },
      dedupeKey: `friend-accept:${actorId}:${requesterId}`,
    });
  }

  return {
    success: true,
    state: nextState,
    notification: toNotificationDTO(updated),
    unreadCount,
  };
}
