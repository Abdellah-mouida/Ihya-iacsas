import crypto from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("Friend requests in notifications inbox T9");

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

async function createUser(label: string) {
  const suffix = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const email = `notif-fr-${label.toLowerCase()}-${suffix}@example.test`;
  const password = crypto.randomBytes(18).toString("base64url") + String.fromCharCode(65, 97, 49, 33);
  const passwordHash = await bcrypt.hash(password, 6);
  const name = `FriendReq_${label}_${suffix.slice(-4)}`;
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
  await prisma.friendship.deleteMany({
    where: { OR: [{ requesterId: { in: userIds } }, { addresseeId: { in: userIds } }] },
  });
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

test.describe("16-T9: Friend requests in-place actions in notifications inbox", () => {
  test.describe.configure({ timeout: 150_000 });

  test("Accept and Decline act in-place, update item state & unread count live, notify requester, and clicking item body opens requests page", async ({
    browser,
  }) => {
    const prevChat = await setChatEnabled(true);
    const createdIds: string[] = [];

    try {
      const userA = await createUser("Accept");
      const userB = await createUser("Recipient");
      const userC = await createUser("Decline");
      const userD = await createUser("Navigate");
      createdIds.push(userA.id, userB.id, userC.id, userD.id);

      const pageA = await loginPage(browser, userA.email, userA.password);
      const pageC = await loginPage(browser, userC.email, userC.password);
      const pageD = await loginPage(browser, userD.email, userD.password);
      const pageB = await loginPage(browser, userB.email, userB.password);

      try {
        // Send 3 friend requests to userB through the real API, then close requester contexts early
        for (const p of [pageA, pageC, pageD]) {
          const ok = await p.evaluate(async (targetUserId) => {
            const res = await fetch("/api/chat/friends", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "send", targetUserId }),
            });
            return res.ok;
          }, userB.id);
          expect(ok).toBe(true);
          await p.context().close();
        }

        const notifA = await prisma.notification.findFirstOrThrow({
          where: { userId: userB.id, type: "FRIEND_REQUEST_RECEIVED", data: { path: ["actorId"], equals: userA.id } },
        });
        const notifC = await prisma.notification.findFirstOrThrow({
          where: { userId: userB.id, type: "FRIEND_REQUEST_RECEIVED", data: { path: ["actorId"], equals: userC.id } },
        });
        const notifD = await prisma.notification.findFirstOrThrow({
          where: { userId: userB.id, type: "FRIEND_REQUEST_RECEIVED", data: { path: ["actorId"], equals: userD.id } },
        });

        await pageB.goto("/notifications", { waitUntil: "domcontentloaded" });
        const inbox = pageB.locator('[data-testid="notifications-inbox"]');
        await expect(inbox).toBeVisible({ timeout: 15_000 });
        await expect(pageB.locator('[data-testid="notifications-inbox-unread-count"]')).toHaveText("3");

        // 1. In-place Accept on notifA
        await pageB.locator(`[data-testid="notification-friend-accept-${notifA.id}"]`).click();
        await expect(pageB.locator(`[data-testid="notification-friend-state-${notifA.id}"]`)).toContainText(
          "Accepted",
          { timeout: 10_000 },
        );
        await expect(pageB.locator(`[data-testid="notification-friend-accept-${notifA.id}"]`)).toHaveCount(0);
        await expect(pageB.locator('[data-testid="notifications-inbox-unread-count"]')).toHaveText("2");
        expect(new URL(pageB.url()).pathname).toBe("/notifications");

        // Requester A got their own FRIEND_REQUEST_ACCEPTED notification
        await expect
          .poll(
            () =>
              prisma.notification.count({
                where: { userId: userA.id, type: "FRIEND_REQUEST_ACCEPTED" },
              }),
            { timeout: 10_000 },
          )
          .toBe(1);

        // 2. In-place Decline on notifC
        await pageB.locator(`[data-testid="notification-friend-decline-${notifC.id}"]`).click();
        await expect(pageB.locator(`[data-testid="notification-friend-state-${notifC.id}"]`)).toContainText(
          "Declined",
          { timeout: 10_000 },
        );
        await expect(pageB.locator(`[data-testid="notification-friend-decline-${notifC.id}"]`)).toHaveCount(0);
        await expect(pageB.locator('[data-testid="notifications-inbox-unread-count"]')).toHaveText("1");
        expect(new URL(pageB.url()).pathname).toBe("/notifications");

        // Reload /notifications and confirm Accepted/Declined state persists
        await pageB.reload({ waitUntil: "domcontentloaded" });
        await expect(pageB.locator(`[data-testid="notification-friend-state-${notifA.id}"]`)).toContainText(
          "Accepted",
          { timeout: 10_000 },
        );
        await expect(pageB.locator(`[data-testid="notification-friend-state-${notifC.id}"]`)).toContainText(
          "Declined",
          { timeout: 10_000 },
        );

        // 3. Clicking elsewhere on notifD opens /messages?tab=friends&requests=1 where accepting works
        await pageB.locator(`[data-testid="notification-open-${notifD.id}"]`).click();
        await pageB.waitForURL(
          (u) => u.pathname === "/messages" && u.searchParams.get("tab") === "friends",
          { timeout: 15_000 },
        );
        await expect(pageB.locator(`[data-testid="accept-friend-${userD.id}"]`)).toBeVisible({
          timeout: 15_000,
        });
        await pageB.locator(`[data-testid="accept-friend-${userD.id}"]`).click();
        await expect
          .poll(
            () =>
              prisma.friendship.findFirst({
                where: { requesterId: userD.id, addresseeId: userB.id },
                select: { status: true },
              }),
            { timeout: 10_000 },
          )
          .toEqual({ status: "ACCEPTED" });
      } finally {
        await pageA.context().close().catch(() => {});
        await pageC.context().close().catch(() => {});
        await pageD.context().close().catch(() => {});
        await pageB.context().close().catch(() => {});
      }
    } finally {
      await cleanupUsers(createdIds);
      await restoreChatEnabled(prevChat);
    }
  });
});
