import crypto from "node:crypto";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { checkTokenBucket } from "../src/lib/rate-limit";
import { decryptMessage, loadKeyringFromEnv } from "../src/lib/chat/crypto-core";
import { assertDevBranchDatabase } from "./helpers/dev-guard";
import { createRuntimeTestPassword } from "./helpers/synthetic-user";

assertDevBranchDatabase("Chat send queue & token bucket T10");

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
      where: { key: "chatEnabled", value: prev },
      create: { key: "chatEnabled", value: prev },
      update: { value: prev },
    });
  }
}

async function createUser(label: string) {
  const suffix = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const email = `queue-t10-${label.toLowerCase()}-${suffix}@example.test`;
  const password = createRuntimeTestPassword();
  const passwordHash = await bcrypt.hash(password, 6);
  const name = `Queue_${label}_${suffix.slice(-4)}`;
  const user = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      emailVerified: new Date(),
      onboardingCompletedAt: new Date(),
      termsAcceptedAt: new Date(),
      termsVersion: "2026-10-11",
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
): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => {
    localStorage.setItem("ihyaa-locale", "en");
    localStorage.setItem("ihyaa-theme", "light");
    document.cookie = "ihyaa-locale=en; path=/";
    document.cookie = "ihyaa-theme=light; path=/";
  });
  const page = await ctx.newPage();
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-testid="login-email-input"]', { timeout: 20_000 });
  await page.fill('[data-testid="login-email-input"]', email);
  await page.fill('[data-testid="login-password-input"]', password);
  await page.click('[data-testid="login-submit-btn"]');
  await page.waitForURL((u) => !u.pathname.includes("/login"), { timeout: 45_000 });
  return { ctx, page };
}

async function cleanup(userIds: string[], conversationIds: string[]) {
  if (conversationIds.length > 0) {
    await prisma.message.deleteMany({ where: { conversationId: { in: conversationIds } } });
    await prisma.conversationMember.deleteMany({
      where: { conversationId: { in: conversationIds } },
    });
    await prisma.conversation.deleteMany({ where: { id: { in: conversationIds } } });
  }
  if (userIds.length > 0) {
    await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.friendship.deleteMany({
      where: {
        OR: [{ requesterId: { in: userIds } }, { addresseeId: { in: userIds } }],
      },
    });
    await prisma.rateLimit.deleteMany({
      where: { OR: userIds.map((id) => ({ key: { contains: id } })) },
    });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
}

test.describe("16-T10: Non-blocking chat send queue & token bucket", () => {
  test.describe.configure({ timeout: 150_000 });

  test("8 offline-queued messages flush in order when back online, pending never disables send, and client 10-in-3s burst shows Slow down", async ({
    browser,
  }) => {
    const prevChat = await setChatEnabled(true);
    const createdUsers: string[] = [];
    const createdConvs: string[] = [];
    let ctxA: BrowserContext | null = null;

    try {
      const userA = await createUser("A");
      const userB = await createUser("B");
      createdUsers.push(userA.id, userB.id);

      const pairKey = [userA.id, userB.id].sort().join(":");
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
          keyEpoch: 1,
          lastMessageAt: new Date(),
          members: {
            create: [
              { userId: userA.id, lastReadAt: new Date(), lastDeliveredAt: new Date() },
              { userId: userB.id, lastReadAt: new Date(), lastDeliveredAt: new Date() },
            ],
          },
        },
      });
      createdConvs.push(dm.id);

      const loginA = await loginContext(browser, userA.email, userA.password);
      ctxA = loginA.ctx;
      const pageA = loginA.page;

      await pageA.goto(`/messages?c=${encodeURIComponent(dm.id)}`, {
        waitUntil: "domcontentloaded",
      });
      const composer = pageA.locator('[data-testid="chat-composer-input"]');
      const sendBtn = pageA.locator('[data-testid="chat-send-btn"]');
      await expect(composer).toBeVisible({ timeout: 20_000 });

      // 1) Simulate offline and queue 8 messages rapidly
      await ctxA.setOffline(true);

      const offlineBodies = Array.from({ length: 8 }, (_, i) => `Offline burst #${i + 1}`);
      for (const body of offlineBodies) {
        await composer.fill(body);
        await expect(sendBtn).toBeEnabled();
        await sendBtn.click();
      }

      // Pending messages must never disable the send button when new text is entered
      await composer.fill("Pending check draft");
      await expect(sendBtn).toBeEnabled();
      await composer.fill("");

      // All 8 pending bubbles must be visible in sending state, without Slow down toast
      const sendingIndicators = pageA.locator('[data-delivery-state="sending"]');
      await expect(sendingIndicators).toHaveCount(8, { timeout: 10_000 });
      await expect(
        pageA.locator('[data-sonner-toast]', { hasText: /Slow down/i }),
      ).toHaveCount(0);

      // 2) Go back online -> all 8 flush in order via token bucket (cap 10)
      await ctxA.setOffline(false);

      await expect(sendingIndicators).toHaveCount(0, { timeout: 60_000 });
      await expect(pageA.locator('[data-testid^="msg-retry-"]')).toHaveCount(0);

      // Verify exact DB order and no duplicates
      loadKeyringFromEnv();
      const rows = await prisma.message.findMany({
        where: { conversationId: dm.id, senderId: userA.id },
        orderBy: { createdAt: "asc" },
      });
      expect(rows).toHaveLength(8);
      const decryptedBodies = rows.map(
        (r) =>
          decryptMessage({
            ciphertext: r.ciphertext,
            nonce: r.nonce,
            keyVersion: r.keyVersion,
            keyEpoch: r.keyEpoch,
            conversationId: dm.id,
            messageId: r.id,
            senderId: r.senderId ?? userA.id,
          }) ?? "",
      );
      expect(decryptedBodies).toEqual(offlineBodies);

      // Verify DOM text order matches
      const renderedText = await pageA.locator('[data-testid^="chat-message-"]').allInnerTexts();
      let searchFrom = -1;
      for (const expectedBody of offlineBodies) {
        const idx = renderedText.findIndex((txt, i) => i > searchFrom && txt.includes(expectedBody));
        expect(idx).toBeGreaterThan(searchFrom);
        searchFrom = idx;
      }

      // 3) Fire 10 rapid messages in <3s -> client warns "Slow down" and keeps send enabled
      for (let i = 1; i <= 10; i++) {
        await composer.fill(`Rapid spam #${i}`);
        if (i === 1 || i === 10) {
          await expect(sendBtn).toBeEnabled();
        }
        await composer.press("Enter");
      }

      await expect(
        pageA.locator('[data-sonner-toast]', { hasText: /Slow down/i }).first(),
      ).toBeVisible({ timeout: 5_000 });
      await composer.fill("Still enabled during slowdown");
      await expect(sendBtn).toBeEnabled();
    } finally {
      await ctxA?.close().catch(() => {});
      await cleanup(createdUsers, createdConvs);
      await restoreChatEnabled(prevChat);
    }
  });

  test("server token bucket throttles scripted 30-message flood in 2s and preserves clientId idempotency", async ({
    browser,
  }) => {
    const prevChat = await setChatEnabled(true);
    const createdUsers: string[] = [];
    const createdConvs: string[] = [];
    let ctxA: BrowserContext | null = null;

    try {
      const userA = await createUser("FloodA");
      const userB = await createUser("FloodB");
      createdUsers.push(userA.id, userB.id);

      const pairKey = [userA.id, userB.id].sort().join(":");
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
          keyEpoch: 1,
          lastMessageAt: new Date(),
          members: {
            create: [
              { userId: userA.id, lastReadAt: new Date(), lastDeliveredAt: new Date() },
              { userId: userB.id, lastReadAt: new Date(), lastDeliveredAt: new Date() },
            ],
          },
        },
      });
      createdConvs.push(dm.id);

      const loginA = await loginContext(browser, userA.email, userA.password);
      ctxA = loginA.ctx;
      const pageA = loginA.page;

      // Verify idempotent clientId before exhausting bucket
      const idempClientId = `idemp-${crypto.randomUUID()}`;
      const r1 = await pageA.request.post("/api/chat/messages", {
        data: { conversationId: dm.id, body: "Idempotent check", clientId: idempClientId },
      });
      expect(r1.status()).toBe(201);
      const j1 = (await r1.json()) as { message: { id: string } };

      const r2 = await pageA.request.post("/api/chat/messages", {
        data: { conversationId: dm.id, body: "Idempotent check", clientId: idempClientId },
      });
      expect(r2.status()).toBe(200);
      const j2 = (await r2.json()) as { message: { id: string } };
      expect(j2.message.id).toBe(j1.message.id);

      // Clear rate limit so flood starts with full capacity=10 bucket
      await prisma.rateLimit.deleteMany({
        where: { key: { contains: userA.id } },
      });

      // Scripted flood of 30 calls against the conversation token bucket (cap 10, 2/s refill)
      const bucketKey = `chat:tb:${userA.id}:${dm.id}`;
      const bucketResults = await Promise.all(
        Array.from({ length: 30 }, () => checkTokenBucket(bucketKey, 10, 2)),
      );
      const bucketAllowed = bucketResults.filter((r) => r.allowed).length;
      const bucketDenied = bucketResults.filter((r) => !r.allowed).length;
      expect(bucketAllowed).toBeGreaterThanOrEqual(10);
      expect(bucketAllowed).toBeLessThanOrEqual(20);
      expect(bucketDenied).toBeGreaterThanOrEqual(10);

      // Verify HTTP POST /api/chat/messages enforces 60/min user cap with 429 RATE_LIMITED
      await prisma.rateLimit.upsert({
        where: { key: `chat:msg:min:${userA.id}` },
        create: {
          key: `chat:msg:min:${userA.id}`,
          count: 59,
          expiresAt: new Date(Date.now() + 60_000),
        },
        update: {
          count: 59,
          expiresAt: new Date(Date.now() + 60_000),
        },
      });
      await prisma.rateLimit.deleteMany({ where: { key: bucketKey } });

      const okRes = await pageA.request.post("/api/chat/messages", {
        data: {
          conversationId: dm.id,
          body: "Minute cap #60",
          clientId: `cap60-${crypto.randomUUID()}`,
        },
      });
      expect(okRes.status()).toBe(201);

      const throttledRes = await pageA.request.post("/api/chat/messages", {
        data: {
          conversationId: dm.id,
          body: "Minute cap #61",
          clientId: `cap61-${crypto.randomUUID()}`,
        },
      });
      expect(throttledRes.status()).toBe(429);
      const throttledJson = (await throttledRes.json()) as { code?: string };
      expect(throttledJson.code).toBe("RATE_LIMITED");
    } finally {
      await ctxA?.close().catch(() => {});
      await cleanup(createdUsers, createdConvs);
      await restoreChatEnabled(prevChat);
    }
  });
});
