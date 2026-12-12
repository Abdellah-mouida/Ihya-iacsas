import { after } from "next/server";
import arMessages from "../../locales/ar.json";
import enMessages from "../../locales/en.json";
import { conversationHref } from "@/lib/chat/conversation-href";
import { hasLiveRealtimeConnection } from "@/lib/chat/realtime";
import {
  getNotificationDefinition,
  interpolateNotificationTemplate,
  resolveNotificationTargetUrl,
  type NotificationItemDTO,
} from "@/lib/notifications-shared";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";

export const EXPO_PUSH_ENDPOINT = "https://exp.host/--/api/v2/push/send";
export const EXPO_PUSH_BATCH_SIZE = 100;
export const PUSH_HOURLY_CAP = 60;
export const CHAT_PUSH_COALESCE_SECONDS = 30;
const PUSH_REQUEST_TIMEOUT_MS = 8_000;
const RETRY_DELAYS_MS = [300, 900];

export interface ExpoPushMessage {
  to: string;
  title: string;
  body: string;
  data: Record<string, string | number | boolean>;
  channelId: "default" | "messages";
  sound: "default";
  priority: "high";
  ttl: number;
  badge?: number;
}

interface ExpoPushTicket {
  status: "ok" | "error";
  id?: string;
  message?: string;
  details?: { error?: string };
}

export interface PushDispatchDeps {
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
  isRecipientLive?: (userId: string) => Promise<boolean>;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function resolveLocaleStrings(locale: "ar" | "en") {
  return locale === "en" ? enMessages : arMessages;
}

function resolveDeviceLocale(
  deviceLocale?: string | null,
  userLocale?: string | null,
): "ar" | "en" {
  if (deviceLocale === "en" || deviceLocale === "ar") return deviceLocale;
  if (userLocale === "en" || userLocale === "ar") return userLocale;
  return "ar";
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export function scheduleBackgroundPush(task: () => Promise<void>): void {
  const run = () =>
    task().catch((err) => {
      console.warn(
        "[push] Background push dispatch failed:",
        err instanceof Error ? err.message : "unknown_error",
      );
    });

  try {
    after(run);
  } catch {
    void run();
  }
}

export async function sendExpoPushMessages(
  messages: ExpoPushMessage[],
  deps: PushDispatchDeps = {},
): Promise<{ sent: number; disabledTokens: number; failed: number }> {
  if (messages.length === 0) {
    return { sent: 0, disabledTokens: 0, failed: 0 };
  }

  const fetchImpl = deps.fetchImpl ?? fetch;
  const sleep = deps.sleep ?? defaultSleep;
  const now = deps.now ?? (() => new Date());
  const accessToken = process.env.EXPO_ACCESS_TOKEN?.trim();

  const headers: Record<string, string> = {
    Accept: "application/json",
    "Accept-Encoding": "gzip, deflate",
    "Content-Type": "application/json",
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let sent = 0;
  let disabledTokens = 0;
  let failed = 0;
  const tokensToDisable: string[] = [];

  for (const batch of chunkArray(messages, EXPO_PUSH_BATCH_SIZE)) {
    let response: Response | null = null;
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      try {
        response = await fetchImpl(EXPO_PUSH_ENDPOINT, {
          method: "POST",
          headers,
          body: JSON.stringify(batch),
          signal: AbortSignal.timeout(PUSH_REQUEST_TIMEOUT_MS),
        });
        if (response.ok || (response.status !== 429 && response.status < 500)) {
          break;
        }
      } catch (err) {
        if (attempt === RETRY_DELAYS_MS.length) {
          console.warn(
            "[push] Expo push request failed after retries:",
            err instanceof Error ? err.message : "network_error",
          );
          response = null;
        }
      }
      if (attempt < RETRY_DELAYS_MS.length) {
        await sleep(RETRY_DELAYS_MS[attempt]!);
      }
    }

    if (!response || !response.ok) {
      failed += batch.length;
      if (response) {
        console.warn("[push] Expo push batch HTTP error:", {
          status: response.status,
          batchSize: batch.length,
        });
      }
      continue;
    }

    let parsed: { data?: ExpoPushTicket[] } | null = null;
    try {
      parsed = (await response.json()) as { data?: ExpoPushTicket[] };
    } catch {
      failed += batch.length;
      continue;
    }

    const tickets = Array.isArray(parsed?.data) ? parsed.data : [];
    for (let i = 0; i < batch.length; i++) {
      const ticket = tickets[i];
      const msg = batch[i]!;
      if (!ticket) {
        failed += 1;
        continue;
      }
      if (ticket.status === "ok") {
        sent += 1;
        continue;
      }

      const errorCode = ticket.details?.error || "UNKNOWN_TICKET_ERROR";
      if (errorCode === "DeviceNotRegistered") {
        tokensToDisable.push(msg.to);
        disabledTokens += 1;
      } else {
        failed += 1;
        console.warn("[push] Expo ticket error (token redacted):", {
          errorCode,
          channelId: msg.channelId,
        });
      }
    }
  }

  if (tokensToDisable.length > 0) {
    await prisma.pushDevice
      .updateMany({
        where: { token: { in: tokensToDisable }, disabledAt: null },
        data: { disabledAt: now() },
      })
      .catch(() => {});
  }

  return { sent, disabledTokens, failed };
}

async function getActiveDevicesForUsers(userIds: string[], now: Date) {
  if (userIds.length === 0) return [];
  return prisma.pushDevice.findMany({
    where: {
      userId: { in: userIds },
      disabledAt: null,
      OR: [
        { apiSessionId: null },
        {
          apiSession: {
            revokedAt: null,
            expiresAt: { gt: now },
          },
        },
      ],
    },
    select: {
      id: true,
      userId: true,
      token: true,
      locale: true,
      user: {
        select: { locale: true },
      },
    },
  });
}

async function computeTotalUnreadBadge(userId: string): Promise<number> {
  const [notifUnread, msgRows] = await Promise.all([
    prisma.notification.count({
      where: { userId, readAt: null },
    }),
    prisma.$queryRaw<Array<{ cnt: number }>>`
      SELECT COUNT(*)::int AS cnt
      FROM "Message" m
      INNER JOIN "Conversation" c ON c."id" = m."conversationId"
      INNER JOIN "ConversationMember" cm
        ON cm."conversationId" = m."conversationId"
        AND cm."userId" = ${userId}
        AND cm."leftAt" IS NULL
        AND cm."muted" = false
      WHERE c."type" <> 'PUBLIC'
        AND m."deletedAt" IS NULL
        AND (m."senderId" IS NULL OR m."senderId" <> ${userId})
        AND m."createdAt" > cm."lastReadAt"
    `.catch(() => [{ cnt: 0 }]),
  ]);

  return Math.max(1, notifUnread + (msgRows[0]?.cnt ?? 0));
}

export async function dispatchNotificationPush(
  userId: string,
  notification: NotificationItemDTO,
  deps: PushDispatchDeps = {},
): Promise<{ sent: number; skipped: boolean }> {
  const def = getNotificationDefinition(notification.type);
  if (!def) {
    return { sent: 0, skipped: true };
  }

  const now = (deps.now ?? (() => new Date()))();
  const devices = await getActiveDevicesForUsers([userId], now);
  if (devices.length === 0) {
    return { sent: 0, skipped: true };
  }

  const [hrLimit, badge] = await Promise.all([
    checkRateLimit(`push:hr:${userId}`, PUSH_HOURLY_CAP, 3600),
    computeTotalUnreadBadge(userId),
  ]);
  if (!hrLimit.allowed) {
    return { sent: 0, skipped: true };
  }

  const route = resolveNotificationTargetUrl(notification);

  const payloads: ExpoPushMessage[] = devices.map((device) => {
    const locale = resolveDeviceLocale(device.locale, device.user.locale);
    const strings = resolveLocaleStrings(locale);
    const typeStrings =
      strings.notifications.types[
        def.type as keyof typeof strings.notifications.types
      ];
    const title = interpolateNotificationTemplate(
      typeStrings?.title ?? strings.notifications.pageTitle,
      notification.params,
      locale,
    );
    const body = interpolateNotificationTemplate(
      typeStrings?.body ?? "",
      notification.params,
      locale,
    );

    return {
      to: device.token,
      title,
      body,
      data: {
        notificationId: notification.id,
        type: notification.type,
        route,
      },
      channelId: "default",
      sound: "default",
      priority: "high",
      ttl: 3600,
      badge,
    };
  });

  const result = await sendExpoPushMessages(payloads, deps);
  return { sent: result.sent, skipped: false };
}

export async function dispatchChatMessagePush(
  params: {
    conversationId: string;
    conversationType: "PUBLIC" | "DM" | "ROOM";
    conversationName?: string | null;
    messageId: string;
    senderId: string;
    senderName?: string | null;
    hasAttachments?: boolean;
  },
  deps: PushDispatchDeps = {},
): Promise<{ sent: number; skippedRecipients: number }> {
  // Never push public-chat messages
  if (params.conversationType === "PUBLIC") {
    return { sent: 0, skippedRecipients: 0 };
  }

  const now = (deps.now ?? (() => new Date()))();
  const isRecipientLive = deps.isRecipientLive ?? hasLiveRealtimeConnection;

  const members = await prisma.conversationMember.findMany({
    where: {
      conversationId: params.conversationId,
      userId: { not: params.senderId },
      leftAt: null,
      muted: false,
      user: {
        chatBannedAt: null,
        chatTermsAcceptedAt: { not: null },
      },
    },
    select: {
      userId: true,
      lastReadAt: true,
      user: { select: { locale: true } },
    },
  });

  if (members.length === 0) {
    return { sent: 0, skippedRecipients: 0 };
  }

  let skippedRecipients = 0;
  const eligibilityChecks = await Promise.all(
    members.map(async (m) => {
      if (await isRecipientLive(m.userId)) {
        return null;
      }

      const [coalesceRl, hrRl] = await Promise.all([
        checkRateLimit(
          `push:chat:${m.userId}:${params.conversationId}`,
          1,
          CHAT_PUSH_COALESCE_SECONDS,
        ),
        checkRateLimit(`push:hr:${m.userId}`, PUSH_HOURLY_CAP, 3600),
      ]);
      if (!coalesceRl.allowed || !hrRl.allowed) {
        return null;
      }

      return {
        userId: m.userId,
        lastReadAt: m.lastReadAt,
        locale: m.user.locale,
      };
    }),
  );

  const eligibleMembers: Array<{
    userId: string;
    lastReadAt: Date;
    locale: string | null;
  }> = [];
  for (const item of eligibilityChecks) {
    if (item) {
      eligibleMembers.push(item);
    } else {
      skippedRecipients += 1;
    }
  }

  if (eligibleMembers.length === 0) {
    return { sent: 0, skippedRecipients };
  }

  const devices = await getActiveDevicesForUsers(
    eligibleMembers.map((m) => m.userId),
    now,
  );
  if (devices.length === 0) {
    return { sent: 0, skippedRecipients };
  }

  const devicesByUser = new Map<string, typeof devices>();
  for (const d of devices) {
    const arr = devicesByUser.get(d.userId) ?? [];
    arr.push(d);
    devicesByUser.set(d.userId, arr);
  }

  const route = conversationHref({
    id: params.conversationId,
    type: params.conversationType,
  });
  const senderLabel = params.senderName?.trim() || "Ihyaa";
  const payloads: ExpoPushMessage[] = [];

  const memberCounts = await Promise.all(
    eligibleMembers.map(async (member) => {
      const userDevices = devicesByUser.get(member.userId);
      if (!userDevices || userDevices.length === 0) return null;

      const [unreadInConv, totalBadge] = await Promise.all([
        prisma.message.count({
          where: {
            conversationId: params.conversationId,
            deletedAt: null,
            senderId: { not: member.userId },
            createdAt: { gt: member.lastReadAt },
          },
        }),
        computeTotalUnreadBadge(member.userId),
      ]);
      return { member, userDevices, unreadInConv, totalBadge };
    }),
  );

  for (const entry of memberCounts) {
    if (!entry) continue;
    const { member, userDevices, unreadInConv, totalBadge } = entry;

    for (const device of userDevices) {
      const locale = resolveDeviceLocale(device.locale, member.locale);
      const strings = resolveLocaleStrings(locale);
      const pushStrings = strings.notifications.push;
      const title =
        params.conversationType === "ROOM" && params.conversationName?.trim()
          ? params.conversationName.trim()
          : senderLabel || pushStrings.fallbackTitle;

      let body: string;
      if (params.hasAttachments) {
        body = pushStrings.sentPhoto.replace("{senderName}", senderLabel);
      } else if (unreadInConv > 1) {
        body = pushStrings.newMessageCount
          .replace("{count}", String(unreadInConv))
          .replace("{senderName}", senderLabel);
      } else {
        body = pushStrings.newMessage.replace("{senderName}", senderLabel);
      }

      payloads.push({
        to: device.token,
        title,
        body,
        data: {
          type: "CHAT_MESSAGE",
          conversationId: params.conversationId,
          messageId: params.messageId,
          route,
        },
        channelId: "messages",
        sound: "default",
        priority: "high",
        ttl: 3600,
        badge: totalBadge,
      });
    }
  }

  const res = await sendExpoPushMessages(payloads, deps);
  return { sent: res.sent, skippedRecipients };
}
