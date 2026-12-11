import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import {
  dispatchChatMessagePush,
  dispatchNotificationPush,
  EXPO_PUSH_ENDPOINT,
  sendExpoPushMessages,
  type ExpoPushMessage,
} from "../src/lib/push";
import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("Expo Push Delivery tests");

function makeExpoToken(tag: string): string {
  return `ExponentPushToken[push_${tag}_${randomBytes(6).toString("hex")}]`;
}

function makeFakeFetch(
  responses: Array<{
    status: number;
    body?: unknown;
  }>,
  capturedBodies: ExpoPushMessage[][],
): typeof fetch {
  let idx = 0;
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    expect(String(input)).toBe(EXPO_PUSH_ENDPOINT);
    if (init?.body && typeof init.body === "string") {
      capturedBodies.push(JSON.parse(init.body) as ExpoPushMessage[]);
    }
    const spec = responses[Math.min(idx, responses.length - 1)]!;
    idx += 1;
    return new Response(JSON.stringify(spec.body ?? {}), {
      status: spec.status,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
}

test.describe("T2: Expo Push Delivery & Coalescing", () => {
  test.describe.configure({ timeout: 180_000 });
  const createdUserIds: string[] = [];
  const createdConvIds: string[] = [];
  const rateLimitKeys: string[] = [];

  test.afterAll(async () => {
    test.setTimeout(120_000);
    await Promise.all([
      rateLimitKeys.length > 0
        ? prisma.rateLimit
            .deleteMany({ where: { key: { in: rateLimitKeys } } })
            .catch(() => {})
        : Promise.resolve(),
      createdConvIds.length > 0
        ? prisma.conversation
            .deleteMany({ where: { id: { in: createdConvIds } } })
            .catch(() => {})
        : Promise.resolve(),
      createdUserIds.length > 0
        ? prisma.user
            .deleteMany({ where: { id: { in: createdUserIds } } })
            .catch(() => {})
        : Promise.resolve(),
    ]);
  });

  async function createUser(opts?: { locale?: "ar" | "en" }) {
    const suffix = randomBytes(5).toString("hex");
    const email = `push.t2.${suffix}@example.test`;
    const user = await prisma.user.create({
      data: {
        name: `PushUser ${suffix}`,
        email,
        locale: opts?.locale ?? "ar",
        passwordHash: await bcrypt.hash(randomBytes(12).toString("hex"), 4),
        emailVerified: new Date(),
        onboardingCompletedAt: new Date(),
        chatTermsAcceptedAt: new Date(),
        termsAcceptedAt: new Date(),
        termsVersion: "2026-04",
      },
      select: { id: true, name: true, email: true },
    });
    createdUserIds.push(user.id);
    rateLimitKeys.push(`push:hr:${user.id}`);
    return user;
  }

  test("chunks batches > 100, retries 429/5xx, and sets disabledAt on DeviceNotRegistered", async () => {
    const user = await createUser({ locale: "en" });
    const badToken = makeExpoToken("unreg");
    const goodToken = makeExpoToken("ok");

    await prisma.pushDevice.createMany({
      data: [
        { userId: user.id, token: badToken, platform: "ANDROID", locale: "en" },
        { userId: user.id, token: goodToken, platform: "IOS", locale: "en" },
      ],
    });

    const messages: ExpoPushMessage[] = Array.from({ length: 102 }, (_, i) => ({
      to: i === 0 ? badToken : i === 1 ? goodToken : makeExpoToken(`extra_${i}`),
      title: "Test",
      body: "Body",
      data: { idx: i },
      channelId: "default",
      sound: "default",
      priority: "high",
      ttl: 3600,
    }));

    const capturedBodies: ExpoPushMessage[][] = [];
    const fetchImpl = makeFakeFetch(
      [
        { status: 503, body: { error: "busy" } },
        {
          status: 200,
          body: {
            data: Array.from({ length: 100 }, (_, i) =>
              i === 0
                ? { status: "error", details: { error: "DeviceNotRegistered" } }
                : { status: "ok", id: `t_${i}` },
            ),
          },
        },
        {
          status: 200,
          body: {
            data: [
              { status: "ok", id: "t_100" },
              { status: "ok", id: "t_101" },
            ],
          },
        },
      ],
      capturedBodies,
    );

    const res = await sendExpoPushMessages(messages, {
      fetchImpl,
      sleep: async () => {},
    });

    expect(capturedBodies.length).toBe(3); // 1st retry + 2 batches
    expect(capturedBodies[0]!.length).toBe(100);
    expect(capturedBodies[1]!.length).toBe(100);
    expect(capturedBodies[2]!.length).toBe(2);
    expect(res.sent).toBe(101);
    expect(res.disabledTokens).toBe(1);

    const badRow = await prisma.pushDevice.findUnique({
      where: { token: badToken },
      select: { disabledAt: true },
    });
    const goodRow = await prisma.pushDevice.findUnique({
      where: { token: goodToken },
      select: { disabledAt: true },
    });
    expect(badRow?.disabledAt).not.toBeNull();
    expect(goodRow?.disabledAt).toBeNull();
  });

  test("dispatchNotificationPush formats localized title/body, deep route, and skips disabled/revoked devices", async () => {
    const user = await createUser({ locale: "ar" });
    const arToken = makeExpoToken("notif_ar");
    const enToken = makeExpoToken("notif_en");
    const disabledToken = makeExpoToken("notif_dis");
    const revokedToken = makeExpoToken("notif_rev");

    const revokedSession = await prisma.apiSession.create({
      data: {
        userId: user.id,
        familyId: `fam_${randomBytes(6).toString("hex")}`,
        expiresAt: new Date(Date.now() + 3600_000),
        revokedAt: new Date(),
        revokedReason: "LOGOUT",
      },
      select: { id: true },
    });

    await prisma.pushDevice.createMany({
      data: [
        { userId: user.id, token: arToken, platform: "ANDROID", locale: "ar" },
        { userId: user.id, token: enToken, platform: "IOS", locale: "en" },
        {
          userId: user.id,
          token: disabledToken,
          platform: "ANDROID",
          disabledAt: new Date(),
        },
        {
          userId: user.id,
          token: revokedToken,
          platform: "IOS",
          apiSessionId: revokedSession.id,
        },
      ],
    });

    const captured: ExpoPushMessage[][] = [];
    const res = await dispatchNotificationPush(
      user.id,
      {
        id: "notif_test_1",
        type: "BOOKING_APPROVED",
        i18nKey: "notifications.types.BOOKING_APPROVED",
        params: { eventTitleEn: "Summer Camp", eventTitleAr: "المخيم الصيفي" },
        data: { bookingId: "b_1", eventId: "e_1" },
        readAt: null,
        createdAt: new Date().toISOString(),
      },
      {
        fetchImpl: makeFakeFetch(
          [{ status: 200, body: { data: [{ status: "ok" }, { status: "ok" }] } }],
          captured,
        ),
        sleep: async () => {},
      },
    );

    expect(res.sent).toBe(2);
    expect(captured.length).toBe(1);
    const batch = captured[0]!;
    expect(batch.map((m) => m.to).sort()).toEqual([arToken, enToken].sort());

    const arMsg = batch.find((m) => m.to === arToken)!;
    const enMsg = batch.find((m) => m.to === enToken)!;
    expect(arMsg.body).toContain("المخيم الصيفي");
    expect(enMsg.body).toContain("Summer Camp");
    expect(arMsg.data.route).toBe("/profile#bookings");
    expect(arMsg.channelId).toBe("default");
    expect(arMsg.badge).toBeGreaterThanOrEqual(1);
  });

  test("dispatchChatMessagePush skips PUBLIC, muted, live recipients, coalesces 30s, never leaks message text", async () => {
    const [sender, offlinePeer, onlinePeer, mutedPeer] = await Promise.all([
      createUser({ locale: "en" }),
      createUser({ locale: "en" }),
      createUser({ locale: "ar" }),
      createUser({ locale: "en" }),
    ]);

    const senderToken = makeExpoToken("chat_sender");
    const offlineToken = makeExpoToken("chat_off");
    const onlineToken = makeExpoToken("chat_on");
    const mutedToken = makeExpoToken("chat_muted");

    await prisma.pushDevice.createMany({
      data: [
        { userId: sender.id, token: senderToken, platform: "ANDROID", locale: "en" },
        { userId: offlinePeer.id, token: offlineToken, platform: "IOS", locale: "en" },
        { userId: onlinePeer.id, token: onlineToken, platform: "ANDROID", locale: "ar" },
        { userId: mutedPeer.id, token: mutedToken, platform: "IOS", locale: "en" },
      ],
    });

    const room = await prisma.conversation.create({
      data: {
        type: "ROOM",
        name: "Study Room",
        ownerId: sender.id,
        members: {
          create: [
            { userId: sender.id, role: "OWNER" },
            {
              userId: offlinePeer.id,
              role: "MEMBER",
              lastReadAt: new Date(Date.now() - 60_000),
            },
            {
              userId: onlinePeer.id,
              role: "MEMBER",
              lastReadAt: new Date(Date.now() - 60_000),
            },
            {
              userId: mutedPeer.id,
              role: "MEMBER",
              muted: true,
              lastReadAt: new Date(Date.now() - 60_000),
            },
          ],
        },
      },
      select: { id: true },
    });
    createdConvIds.push(room.id);
    rateLimitKeys.push(
      `push:chat:${offlinePeer.id}:${room.id}`,
      `push:chat:${onlinePeer.id}:${room.id}`,
      `push:chat:${mutedPeer.id}:${room.id}`,
    );

    // Public chat never sends pushes
    const pubRes = await dispatchChatMessagePush(
      {
        conversationId: room.id,
        conversationType: "PUBLIC",
        messageId: "m_pub",
        senderId: sender.id,
        senderName: sender.name,
      },
      {
        fetchImpl: makeFakeFetch([], []),
        isRecipientLive: async () => false,
      },
    );
    expect(pubRes.sent).toBe(0);

    // Private room push: only offlinePeer receives push; onlinePeer & mutedPeer & sender skipped
    const captured: ExpoPushMessage[][] = [];
    const roomRes1 = await dispatchChatMessagePush(
      {
        conversationId: room.id,
        conversationType: "ROOM",
        conversationName: "Study Room",
        messageId: "m_room_1",
        senderId: sender.id,
        senderName: sender.name,
        hasAttachments: true,
      },
      {
        fetchImpl: makeFakeFetch(
          [{ status: 200, body: { data: [{ status: "ok" }] } }],
          captured,
        ),
        isRecipientLive: async (uid) => uid === onlinePeer.id,
      },
    );

    expect(roomRes1.sent).toBe(1);
    expect(roomRes1.skippedRecipients).toBe(1);
    expect(captured.length).toBe(1);
    const msg = captured[0]![0]!;
    expect(msg.to).toBe(offlineToken);
    expect(msg.title).toBe("Study Room");
    expect(msg.body).toContain("sent a photo");
    expect(msg.channelId).toBe("messages");
    expect(msg.data).toEqual({
      type: "CHAT_MESSAGE",
      conversationId: room.id,
      messageId: "m_room_1",
      route: `/messages?tab=rooms&conversation=${room.id}`,
    });

    // Second message within 30s in same room is coalesced (0 sent)
    const captured2: ExpoPushMessage[][] = [];
    const roomRes2 = await dispatchChatMessagePush(
      {
        conversationId: room.id,
        conversationType: "ROOM",
        conversationName: "Study Room",
        messageId: "m_room_2",
        senderId: sender.id,
        senderName: sender.name,
      },
      {
        fetchImpl: makeFakeFetch([], captured2),
        isRecipientLive: async (uid) => uid === onlinePeer.id,
      },
    );
    expect(roomRes2.sent).toBe(0);
    expect(captured2.length).toBe(0);
  });
});
