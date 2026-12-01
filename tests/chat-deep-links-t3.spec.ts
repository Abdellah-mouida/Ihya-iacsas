import crypto from "node:crypto";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { conversationHref } from "../src/lib/chat/conversation-href";
import { TERMS_VERSION } from "../src/lib/terms";
import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("Private chat deep links T3");

const prisma = new PrismaClient();

async function setChatEnabled(enabled: boolean): Promise<string | null> {
  const existing = await prisma.systemSetting.findUnique({ where: { key: "chatEnabled" } });
  await prisma.systemSetting.upsert({
    where: { key: "chatEnabled" },
    create: { key: "chatEnabled", value: enabled ? "true" : "false" },
    update: { value: enabled ? "true" : "false" },
  });
  return existing?.value ?? null;
}

async function restoreChatEnabled(prev: string | null) {
  if (prev === null) {
    await prisma.systemSetting.deleteMany({ where: { key: "chatEnabled" } });
  } else {
    await prisma.systemSetting.upsert({
      where: { key: "chatEnabled" },
      create: { key: "chatEnabled", value: prev },
      update: { value: prev },
    });
  }
}

async function createChatUser(label: string) {
  const suffix = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const email = `t3-link-${label.toLowerCase()}-${suffix}@example.test`;
  const password = crypto.randomBytes(18).toString("base64url") + String.fromCharCode(65, 97, 49, 33);
  const passwordHash = await bcrypt.hash(password, 6);
  const name = `T3_${label}_${suffix.slice(-4)}`;
  const user = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      emailVerified: new Date(),
      onboardingCompletedAt: new Date(),
      termsAcceptedAt: new Date(),
      termsVersion: TERMS_VERSION,
      chatTermsAcceptedAt: new Date(),
      sessionVersion: 1,
      city: "Rabat",
      age: 24,
      showOnlineStatus: true,
      showFriendCount: true,
      locale: "en",
      theme: "light",
    },
    select: { id: true },
  });
  return { id: user.id, email, name, password };
}

async function loginContext(
  browser: Browser,
  email: string,
  password: string,
  viewport = { width: 1280, height: 800 },
): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(() => {
    localStorage.setItem("ihyaa-locale", "en");
    localStorage.setItem("ihyaa-theme", "light");
    document.cookie = "ihyaa-locale=en; path=/";
    document.cookie = "ihyaa-theme=light; path=/";
  });
  const page = await ctx.newPage();
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.fill('[data-testid="login-email-input"]', email);
  await page.fill('[data-testid="login-password-input"]', password);
  await page.click('[data-testid="login-submit-btn"]');
  await page.waitForURL((u) => !u.pathname.includes("/login"), { timeout: 20_000 });
  return { ctx, page };
}

async function cleanupUsers(userIds: string[]) {
  if (userIds.length === 0) return;
  await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.invite.deleteMany({
    where: { OR: [{ inviterId: { in: userIds } }, { inviteeId: { in: userIds } }] },
  });
  await prisma.message.deleteMany({ where: { senderId: { in: userIds } } });
  await prisma.conversationMember.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.friendship.deleteMany({
    where: { OR: [{ requesterId: { in: userIds } }, { addresseeId: { in: userIds } }] },
  });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

test.describe("18-T3: Private message deep links, history sync, and neutral not-found", () => {
  test.describe.configure({ timeout: 120_000 });

  test("unit: conversationHref builds canonical links for PUBLIC, DM, and ROOM", () => {
    expect(conversationHref(null)).toBe("/chat");
    expect(conversationHref({ id: "pub_1", type: "PUBLIC" })).toBe("/chat");
    expect(conversationHref({ id: "dm 1/2", type: "DM" })).toBe(
      "/messages?tab=friends&conversation=dm%201%2F2",
    );
    expect(conversationHref({ id: "room_9", type: "ROOM" })).toBe(
      "/messages?tab=rooms&conversation=room_9",
    );
  });

  test("DM toast Show button, room invite link, /chat?conversation redirect, history back, and non-member neutral not-found", async ({
    browser,
  }) => {
    const prevChat = await setChatEnabled(true);
    const createdUserIds: string[] = [];
    let dmId = "";
    let roomId = "";

    try {
      const userA = await createChatUser("A");
      const userB = await createChatUser("B");
      const outsider = await createChatUser("Outsider");
      createdUserIds.push(userA.id, userB.id, outsider.id);

      const [lowId, highId] = [userA.id, userB.id].sort();
      const pairKey = `${lowId}:${highId}`;
      await prisma.friendship.create({
        data: {
          requesterId: userA.id,
          addresseeId: userB.id,
          pairKey,
          status: "ACCEPTED",
        },
      });

      const dm = await prisma.conversation.create({
        data: {
          type: "DM",
          dmPairKey: pairKey,
          members: {
            create: [{ userId: userA.id }, { userId: userB.id }],
          },
        },
        select: { id: true },
      });
      dmId = dm.id;

      // Login User A (desktop) and User B (360px phone viewport)
      const { ctx: ctxA, page: pageA } = await loginContext(
        browser,
        userA.email,
        userA.password,
      );
      const { ctx: ctxB, page: pageB } = await loginContext(
        browser,
        userB.email,
        userB.password,
        { width: 360, height: 800 },
      );

      // Create private room and link invite via real chat APIs
      const roomRes = await pageA.request.post("/api/chat/rooms", {
        data: { name: "T3 Deep Link Room", memberIds: [] },
      });
      expect(roomRes.status()).toBe(201);
      const roomJson = await roomRes.json();
      roomId = roomJson.room.id;

      const invRes = await pageA.request.post(`/api/chat/rooms/${roomId}/invites`, {
        data: { kind: "LINK" },
      });
      expect(invRes.status()).toBe(201);
      const invJson = await invRes.json();
      const inviteToken: string = invJson.token;

      try {
        // 1. User B opens /events on mobile so SSE stream connects
        await pageB.addInitScript(() => {
          const NativeEventSource = window.EventSource;
          (window as unknown as { __t3SseReady?: boolean }).__t3SseReady = false;
          window.EventSource = class extends NativeEventSource {
            constructor(url: string | URL, init?: EventSourceInit) {
              super(url, init);
              if (String(url).includes("/api/chat/realtime/stream")) {
                this.addEventListener("open", () => {
                  (window as unknown as { __t3SseReady?: boolean }).__t3SseReady = true;
                });
              }
            }
          };
        });
        await pageB.goto("/events", { waitUntil: "domcontentloaded" });
        await expect
          .poll(
            () => pageB.evaluate(() => Boolean((window as unknown as { __t3SseReady?: boolean }).__t3SseReady)),
            { timeout: 15_000 },
          )
          .toBe(true);
        await pageB.waitForTimeout(400);

        const dmText = `T3 DM Deep Link ${Date.now()}`;
        const sendRes = await pageA.request.post("/api/chat/messages", {
          data: { conversationId: dm.id, body: dmText },
        });
        expect(sendRes.status()).toBe(201);

        // Toast with "View"/"عرض" action appears -> clicking opens /messages?tab=friends&conversation=<id> and opens mobile thread
        const toastShowBtn = pageB
          .locator('[data-sonner-toast] button')
          .filter({ hasText: /View|Show|عرض/i })
          .first();
        await expect(toastShowBtn).toBeVisible({ timeout: 15_000 });
        await toastShowBtn.click();

        await pageB.waitForURL(
          (u) =>
            u.pathname === "/messages" &&
            u.searchParams.get("tab") === "friends" &&
            u.searchParams.get("conversation") === dm.id,
          { timeout: 15_000 },
        );
        await expect(
          pageB.locator('[data-testid^="msg-bubble-"]').getByText(dmText),
        ).toBeVisible({ timeout: 15_000 });
        await expect(pageB.locator('[data-testid="chat-mobile-back-btn"]')).toBeVisible();

        // Mobile back returns to list and updates URL; browser Back restores thread then list
        await pageB.locator('[data-testid="chat-mobile-back-btn"]').click();
        await pageB.waitForURL(
          (u) =>
            u.pathname === "/messages" &&
            !u.searchParams.get("conversation"),
          { timeout: 10_000 },
        );
        await pageB.goBack();
        await expect(
          pageB.locator('[data-testid^="msg-bubble-"]').getByText(dmText),
        ).toBeVisible({ timeout: 10_000 });
        await pageB.goBack();
        await expect(pageB).toHaveURL(/\/events/);

        // 2. Room invite link acceptance opens /messages?tab=rooms&conversation=<roomId>
        await pageB.goto(`/chat/invite/${inviteToken}`, { waitUntil: "domcontentloaded" });
        await pageB.locator('[data-testid="invite-accept-btn"]').click();
        await pageB.waitForURL(
          (u) =>
            u.pathname === "/messages" &&
            u.searchParams.get("tab") === "rooms" &&
            u.searchParams.get("conversation") === roomId,
          { timeout: 15_000 },
        );
        await expect(
          pageB.locator('[data-testid="chat-conv-header"]').getByText("T3 Deep Link Room"),
        ).toBeVisible({ timeout: 15_000 });

        // 3. Old /chat?conversation=<id> links redirect accurately by conversation type
        await pageB.goto(`/chat?conversation=${dm.id}`, { waitUntil: "domcontentloaded" });
        await pageB.waitForURL(
          (u) =>
            u.pathname === "/messages" &&
            u.searchParams.get("tab") === "friends" &&
            u.searchParams.get("conversation") === dm.id,
          { timeout: 15_000 },
        );

        await pageB.goto(`/chat?conversation=${roomId}`, { waitUntil: "domcontentloaded" });
        await pageB.waitForURL(
          (u) =>
            u.pathname === "/messages" &&
            u.searchParams.get("tab") === "rooms" &&
            u.searchParams.get("conversation") === roomId,
          { timeout: 15_000 },
        );

        const pubConv = await prisma.conversation.findUnique({
          where: { publicKey: "PUBLIC" },
          select: { id: true },
        });
        if (pubConv) {
          await pageB.goto(`/chat?conversation=${pubConv.id}`, {
            waitUntil: "domcontentloaded",
          });
          await pageB.waitForURL((u) => u.pathname === "/chat" && !u.search, {
            timeout: 15_000,
          });
        }
      } finally {
        await ctxA.close();
        await ctxB.close();
      }

      // 4. Non-member and missing conversation IDs render the exact same neutral not-found state
      const { ctx: ctxC, page: pageC } = await loginContext(
        browser,
        outsider.email,
        outsider.password,
      );
      try {
        await pageC.goto(`/messages?tab=friends&conversation=${dm.id}`, {
          waitUntil: "domcontentloaded",
        });
        const nonMemberCard = pageC.locator('[data-testid="chat-conversation-not-found"]');
        await expect(nonMemberCard).toBeVisible({ timeout: 15_000 });
        const nonMemberText = (await nonMemberCard.innerText()).trim();

        await pageC.goto("/messages?tab=friends&conversation=nonexistent_conv_999", {
          waitUntil: "domcontentloaded",
        });
        const missingCard = pageC.locator('[data-testid="chat-conversation-not-found"]');
        await expect(missingCard).toBeVisible({ timeout: 15_000 });
        const missingText = (await missingCard.innerText()).trim();

        expect(nonMemberText).toBe(missingText);

        // Old /chat?conversation=<non-member room> also leads to the same neutral state
        await pageC.goto(`/chat?conversation=${roomId}`, {
          waitUntil: "domcontentloaded",
        });
        await expect(pageC.locator('[data-testid="chat-conversation-not-found"]')).toBeVisible({
          timeout: 15_000,
        });
      } finally {
        await ctxC.close();
      }
    } finally {
      if (dmId) {
        await prisma.message.deleteMany({ where: { conversationId: dmId } });
        await prisma.conversation.deleteMany({ where: { id: dmId } });
      }
      if (roomId) {
        await prisma.invite.deleteMany({ where: { roomId } });
        await prisma.message.deleteMany({ where: { conversationId: roomId } });
        await prisma.conversation.deleteMany({ where: { id: roomId } });
      }
      await cleanupUsers(createdUserIds);
      await restoreChatEnabled(prevChat);
    }
  });
});
