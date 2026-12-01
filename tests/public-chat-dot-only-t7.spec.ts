import crypto from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("Public chat dot-only notifications T7");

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
  const email = `pub-dot-${label.toLowerCase()}-${suffix}@example.test`;
  const password = crypto.randomBytes(18).toString("base64url") + String.fromCharCode(65, 97, 49, 33);
  const passwordHash = await bcrypt.hash(password, 6);
  const name = `PubUser_${label}_${suffix.slice(-4)}`;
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

async function cleanupUsers(userIds: string[]) {
  if (userIds.length === 0) return;
  await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.message.deleteMany({ where: { senderId: { in: userIds } } });
  await prisma.conversationMember.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

async function loginPage(browser: Browser, email: string, password: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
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
  return page;
}

test.describe("16-T7: Public chat dot-only indicator & 5s server coalescing", () => {
  test.describe.configure({ timeout: 90_000 });

  test("public message renders only a dot on Public chat navbar link, no toast, no title count, no DB notification, coalesced <=1 per 5s, and clears on opening /chat", async ({
    browser,
  }) => {
    const prevChat = await setChatEnabled(true);
    const createdIds: string[] = [];

    try {
      const userA1 = await createChatUser("A1");
      const userA2 = await createChatUser("A2");
      const userB = await createChatUser("B");
      createdIds.push(userA1.id, userA2.id, userB.id);

      const pubConv = await prisma.conversation.findUniqueOrThrow({
        where: { publicKey: "PUBLIC" },
        select: { id: true },
      });

      // Ensure User B has zero unread public messages initially
      await prisma.conversationMember.upsert({
        where: { conversationId_userId: { conversationId: pubConv.id, userId: userB.id } },
        create: { conversationId: pubConv.id, userId: userB.id, role: "MEMBER", lastReadAt: new Date() },
        update: { leftAt: null, lastReadAt: new Date() },
      });

      const pageB = await loginPage(browser, userB.email, userB.password);
      const pageA1 = await loginPage(browser, userA1.email, userA1.password);
      const pageA2 = await loginPage(browser, userA2.email, userA2.password);

      try {
        // Intercept SSE chunks on User B to count public.activity vs message.created frames
        let sseBuffer = "";
        const publicActivityCount = () =>
          (sseBuffer.match(/"type":"public\.activity"/g) ?? []).length;
        const publicMessageEventCount = () =>
          (sseBuffer.match(/"type":"message\.created"/g) ?? []).length;

        await pageB.addInitScript(() => {
          const NativeEventSource = window.EventSource;
          (window as unknown as { __sseEvents: string[] }).__sseEvents = [];
          window.EventSource = class extends NativeEventSource {
            constructor(url: string | URL, eventSourceInitDict?: EventSourceInit) {
              super(url, eventSourceInitDict);
              if (String(url).includes("/api/chat/realtime/stream")) {
                this.addEventListener("message", (evt) => {
                  (window as unknown as { __sseEvents: string[] }).__sseEvents.push(
                    String((evt as MessageEvent).data ?? ""),
                  );
                });
              }
            }
          };
        });

        await pageB.goto("/", { waitUntil: "domcontentloaded" });
        const chatLink = pageB.locator('[data-testid="navbar-chat-link"]');
        await expect(chatLink).toBeVisible({ timeout: 20_000 });
        await expect(pageB.locator('[data-testid="navbar-chat-dot"]')).toHaveCount(0);
        await expect(pageB.locator('[data-testid="navbar-chat-badge"]')).toHaveCount(0);

        // Wait until SSE stream is active before sending
        await expect
          .poll(
            () => pageB.evaluate(() => typeof (window as unknown as { __sseEvents?: string[] }).__sseEvents !== "undefined"),
            { timeout: 10_000 },
          )
          .toBe(true);
        await pageB.waitForTimeout(1800);

        const notifBefore = await prisma.notification.count({ where: { userId: userB.id } });

        // Two distinct senders send public messages within <500ms
        const sendFrom = async (p: Page, text: string) => {
          const res = await p.evaluate(
            async ({ convId, body }) => {
              const r = await fetch("/api/chat/messages", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ conversationId: convId, body }),
              });
              return { ok: r.ok, status: r.status };
            },
            { convId: pubConv.id, body: text },
          );
          expect(res.ok).toBe(true);
        };

        await sendFrom(pageA1, "Hello everyone from A1");
        await sendFrom(pageA2, "Second rapid public message from A2");

        // Dot appears on Public chat link with NO numeric count and NO badge
        const chatDot = chatLink.locator('[data-testid="navbar-chat-dot"]');
        await expect(chatDot).toBeVisible({ timeout: 15_000 });
        expect((await chatDot.innerText()).trim()).toBe("");
        await expect(pageB.locator('[data-testid="navbar-chat-badge"]')).toHaveCount(0);

        // Wait 1.5s to ensure no toast, no document.title count, no DB notification
        await pageB.waitForTimeout(1500);
        await expect(pageB.locator("[data-sonner-toast]")).toHaveCount(0);
        const title = await pageB.title();
        expect(title).not.toMatch(/^\(\d+\)\s/);
        const notifAfter = await prisma.notification.count({ where: { userId: userB.id } });
        expect(notifAfter).toBe(notifBefore);

        // Verify server coalescing: 2 message.created frames vs <= 1 public.activity frame within initial 5s window
        const sseEvents = await pageB.evaluate(
          () => (window as unknown as { __sseEvents: string[] }).__sseEvents,
        );
        sseBuffer = sseEvents.join("\n");
        expect(publicMessageEventCount()).toBeGreaterThanOrEqual(2);
        expect(publicActivityCount()).toBe(1);

        // Clicking Public chat opens /chat, marks public conversation read, and clears the unread dot
        const readPromise = pageB.waitForResponse(
          (res) => res.url().includes(`/api/chat/conversations/${pubConv.id}/read`) && res.status() === 200,
          { timeout: 15_000 },
        );
        await chatLink.click();
        await pageB.waitForURL((u) => u.pathname.startsWith("/chat"), { timeout: 15_000 });
        await readPromise;
        await expect(pageB.locator('[data-testid="navbar-chat-dot"]')).toHaveCount(0, {
          timeout: 10_000,
        });

        // Navigating back to / keeps the dot cleared
        await pageB.goto("/", { waitUntil: "domcontentloaded" });
        await expect(pageB.locator('[data-testid="navbar-chat-link"]')).toBeVisible({
          timeout: 15_000,
        });
        await expect(pageB.locator('[data-testid="navbar-chat-dot"]')).toHaveCount(0);
      } finally {
        await pageA1.context().close();
        await pageA2.context().close();
        await pageB.context().close();
      }
    } finally {
      await cleanupUsers(createdIds);
      await restoreChatEnabled(prevChat);
    }
  });
});
