import crypto from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { assertDevBranchDatabase } from "./helpers/dev-guard";
import { encryptMessage } from "../src/lib/chat/crypto-core";

assertDevBranchDatabase();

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

async function createTestUser(label: string, locale: "ar" | "en") {
  const suffix = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const email = `chat-dm-mob-${label.toLowerCase()}-${suffix}@example.test`;
  const password = crypto.randomBytes(18).toString("base64url") + String.fromCharCode(65, 97, 49, 33);
  const passwordHash = await bcrypt.hash(password, 6);
  const displayName = `VeryLongUserNameForOverflowCheck_${label}_${suffix.slice(-4)}`;
  const user = await prisma.user.create({
    data: {
      email,
      name: displayName,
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
      locale,
      theme: "light",
    },
    select: { id: true },
  });
  return { id: user.id, email, name: displayName, password };
}

async function cleanupTestUsers(userIds: string[]) {
  if (userIds.length === 0) return;
  await prisma.message.deleteMany({
    where: { OR: [{ senderId: { in: userIds } }, { conversation: { ownerId: { in: userIds } } }] },
  });
  await prisma.conversationMember.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.conversation.deleteMany({
    where: {
      OR: [
        { ownerId: { in: userIds } },
        ...userIds.map((id) => ({ dmPairKey: { contains: id } })),
      ],
    },
  });
  await prisma.friendship.deleteMany({
    where: { OR: [{ requesterId: { in: userIds } }, { addresseeId: { in: userIds } }] },
  });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

async function signIn(
  browser: Browser,
  email: string,
  password: string,
  viewport: { width: number; height: number },
  locale: "ar" | "en",
) {
  const context = await browser.newContext({ viewport, hasTouch: true });
  await context.addInitScript(
    ({ loc }) => {
      try {
        window.localStorage.setItem("ihyaa-locale", loc);
      } catch {}
    },
    { loc: locale },
  );
  const page = await context.newPage();
  await page.goto("/login?callbackUrl=/messages");
  await expect(page.locator('[data-testid="login-view"]')).toBeVisible({ timeout: 20_000 });
  await page.locator('[data-testid="login-email-input"]').fill(email);
  await page.locator('[data-testid="login-password-input"]').fill(password);
  await page.locator('[data-testid="login-submit-btn"]').click();
  await expect(page).toHaveURL(/^https?:\/\/[^/]+\/messages(?:\?.*)?$/, { timeout: 35_000 });
  return { context, page };
}

async function scanOverflow(page: Page, label: string) {
  const result = await page.evaluate(() => {
    const vw = window.innerWidth;
    const docOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
    const workspace = document.querySelector('[data-testid="chat-workspace"]') as HTMLElement | null;
    const sidebarList = document.querySelector('[data-testid="chat-friends-list"]') as HTMLElement | null;
    const msgScroll = document.querySelector('[data-testid="chat-messages-scroll"]') as HTMLElement | null;
    const msgPane = document.querySelector('[data-testid="chat-conversation-pane"]') as HTMLElement | null;

    const containerIssues: Array<{ name: string; scrollWidth: number; clientWidth: number }> = [];
    for (const [name, el] of [
      ["documentElement", document.documentElement],
      ["body", document.body],
      ["chat-workspace", workspace],
      ["chat-friends-list", sidebarList],
      ["chat-messages-scroll", msgScroll],
      ["chat-conversation-pane", msgPane],
    ] as const) {
      if (el && el.scrollWidth > el.clientWidth + 1) {
        containerIssues.push({ name, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
      }
    }

    const scope = workspace ?? document.body;
    const offenders: Array<{
      tag: string;
      testId: string | null;
      cls: string;
      left: number;
      right: number;
      vw: number;
    }> = [];

    for (const el of scope.querySelectorAll("*")) {
      const htmlEl = el as HTMLElement;
      const style = window.getComputedStyle(htmlEl);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const rect = htmlEl.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.right > vw + 1 || rect.left < -1) {
        offenders.push({
          tag: htmlEl.tagName.toLowerCase(),
          testId: htmlEl.getAttribute("data-testid"),
          cls: typeof htmlEl.className === "string" ? htmlEl.className.slice(0, 120) : "",
          left: Math.round(rect.left * 10) / 10,
          right: Math.round(rect.right * 10) / 10,
          vw,
        });
      }
    }

    return {
      vw,
      docOverflow,
      containerIssues,
      offenders: offenders.slice(0, 15),
    };
  });

  expect(result.docOverflow, `${label}: doc overflow ${JSON.stringify(result)}`).toBe(false);
  expect(result.containerIssues, `${label}: container scrollWidth > clientWidth`).toEqual([]);
  expect(result.offenders, `${label}: element bounds outside viewport [0..${result.vw}]`).toEqual([]);
}

test.describe("16-T2: DM Small-Screen Layout Overflow Scan", () => {
  test.describe.configure({ timeout: 240_000 });

  test("zero horizontal overflow at 320px, 360px, and 390px for DM list, long unbroken text, Arabic, reply, action button, and emoji picker", async ({
    browser,
  }) => {
    const prevEnabled = await setChatEnabled(true);
    const createdIds: string[] = [];

    try {
      const userA = await createTestUser("Alice", "ar");
      const userB = await createTestUser("Bilal", "ar");
      createdIds.push(userA.id, userB.id);

      const pairKey = [userA.id, userB.id].sort().join(":");
      await prisma.friendship.create({
        data: {
          requesterId: userA.id,
          addresseeId: userB.id,
          pairKey,
          status: "ACCEPTED",
        },
      });

      const now = Date.now();
      const dm = await prisma.conversation.create({
        data: {
          type: "DM",
          dmPairKey: pairKey,
          keyEpoch: 1,
          lastMessageAt: new Date(now - 1_000),
          members: {
            create: [
              { userId: userA.id, lastReadAt: new Date(now), lastDeliveredAt: new Date(now) },
              { userId: userB.id, lastReadAt: new Date(now), lastDeliveredAt: new Date(now) },
            ],
          },
        },
      });

      const unbrokenPeer = `https://example.test/${"superlongunbrokensegment".repeat(6)}`;
      const unbrokenOwn = `OWN_UNBROKEN_${"A".repeat(140)}`;
      const arabicMsg =
        "مرحبا بكم في برنامج إحياء للشباب المغربي، هذه رسالة عربية طويلة للتحقق من التفاف النص داخل فقاعات المحادثة الخاصة.";

      const seedOne = async (
        senderId: string,
        plaintext: string,
        createdAt: Date,
        replyToId?: string,
      ) => {
        const msgId = `t2m_${crypto.randomBytes(10).toString("hex")}`;
        const enc = encryptMessage({
          plaintext,
          conversationId: dm.id,
          messageId: msgId,
          senderId,
          keyEpoch: 1,
        });
        return prisma.message.create({
          data: {
            id: msgId,
            conversationId: dm.id,
            senderId,
            type: "TEXT",
            ciphertext: enc.ciphertext,
            nonce: enc.nonce,
            keyVersion: enc.keyVersion,
            keyEpoch: 1,
            replyToId: replyToId ?? null,
            createdAt,
          },
          select: { id: true },
        });
      };

      const seededPeer = await seedOne(userB.id, unbrokenPeer, new Date(now - 30_000));
      const seededArabic = await seedOne(userB.id, arabicMsg, new Date(now - 20_000));
      const seededReply = await seedOne(
        userA.id,
        unbrokenOwn,
        new Date(now - 10_000),
        seededPeer.id,
      );

      const cases: Array<{ vp: { width: number; height: number }; locale: "ar" | "en" }> = [
        { vp: { width: 320, height: 640 }, locale: "ar" },
        { vp: { width: 360, height: 740 }, locale: "ar" },
        { vp: { width: 390, height: 844 }, locale: "ar" },
        { vp: { width: 320, height: 640 }, locale: "en" },
      ];

      const { context, page } = await signIn(
        browser,
        userA.email,
        userA.password,
        cases[0].vp,
        cases[0].locale,
      );
      let currentLocale: "ar" | "en" = cases[0].locale;
      try {
        for (let i = 0; i < cases.length; i += 1) {
          const { vp, locale } = cases[i];
          if (i > 0) {
            await page.setViewportSize(vp);
            if (locale !== currentLocale) {
              await page.evaluate(async (loc) => {
                window.localStorage.setItem("ihyaa-locale", loc);
                await fetch("/api/user/preferences", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ locale: loc }),
                });
              }, locale);
              currentLocale = locale;
            }
            await page.goto("/messages", { waitUntil: "domcontentloaded" });
          }

          await expect(page.locator('[data-testid="chat-workspace"]')).toBeVisible({
            timeout: 20_000,
          });
          await expect(page.locator(`[data-testid="open-dm-${userB.id}"]`)).toBeVisible({
            timeout: 20_000,
          });
          await scanOverflow(page, `${vp.width}px ${locale} list`);

          await page.locator(`[data-testid="open-dm-${userB.id}"]`).click();
          await expect(page.locator(`[data-testid="chat-message-${seededReply.id}"]`)).toBeVisible({
            timeout: 20_000,
          });
          await expect(page.locator(`[data-testid="chat-message-${seededArabic.id}"]`)).toBeVisible();
          await scanOverflow(page, `${vp.width}px ${locale} DM thread`);

          // Long-press unbroken peer message so side action trigger appears next to max-width bubble
          const peerBubble = page.locator(`[data-testid="msg-bubble-${seededPeer.id}"]`);
          await peerBubble.dispatchEvent("pointerdown", {
            pointerType: "touch",
            clientX: 60,
            clientY: 200,
          });
          await page.waitForTimeout(480);
          await peerBubble.dispatchEvent("pointerup", {
            pointerType: "touch",
            clientX: 60,
            clientY: 200,
          });
          await expect(page.locator(`[data-testid="copy-msg-${seededPeer.id}"]`)).toBeVisible();
          await page.locator(`[data-testid="copy-msg-${seededPeer.id}"]`).click();
          await expect(page.locator(`[data-testid="msg-copied-badge-${seededPeer.id}"]`)).toBeVisible();
          await scanOverflow(page, `${vp.width}px ${locale} DM with copied badge`);

          // Open emoji picker on mobile
          await page.locator('[data-testid="chat-emoji-btn"]').click();
          await expect(page.locator('[data-testid="chat-emoji-picker"]')).toBeVisible({
            timeout: 5_000,
          });
          await scanOverflow(page, `${vp.width}px ${locale} DM with emoji picker`);
        }
      } finally {
        await context.close();
      }
    } finally {
      await cleanupTestUsers(createdIds);
      await restoreChatEnabled(prevEnabled);
    }
  });
});

test.afterAll(async () => {
  await prisma.$disconnect();
});
