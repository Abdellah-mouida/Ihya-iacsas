import http from "node:http";
import type { AddressInfo } from "node:net";
import zlib from "node:zlib";
import { expect, test } from "@playwright/test";

import {
  getPostHogCspSources,
  parsePostHogConfig,
  sanitizePostHogProperties,
} from "../src/lib/posthog-config";
import { scrubPostHogEvent } from "../src/lib/posthog-client";
import {
  __resetPostHogLoggerForTest,
  logBookingCreated,
} from "../src/lib/posthog-logger";
import { assertDevBranchDatabase } from "./helpers/dev-guard";
import {
  createRuntimeTestPassword,
  removeSyntheticUser,
} from "./helpers/synthetic-user";
import { prisma } from "../src/lib/prisma";

function decodePostHogBody(buf: Buffer | null, url: string): string {
  if (!buf || buf.length === 0) return "";
  let raw = "";
  try {
    if (buf[0] === 0x1f && buf[1] === 0x8b) {
      raw = zlib.gunzipSync(buf).toString("utf8");
    } else {
      raw = buf.toString("utf8");
    }
  } catch {
    raw = buf.toString("utf8");
  }

  if (raw.startsWith("data=") || url.includes("compression=base64")) {
    const params = new URLSearchParams(raw);
    const dataParam = params.get("data");
    if (dataParam) {
      try {
        const decoded = Buffer.from(dataParam, "base64");
        if (decoded[0] === 0x1f && decoded[1] === 0x8b) {
          return zlib.gunzipSync(decoded).toString("utf8");
        }
        return decoded.toString("utf8");
      } catch {
        return dataParam;
      }
    }
  }
  return raw;
}

test.describe("PostHog analytics, CSP, logging, and privacy", () => {
  test("validates PostHog config & CSP sources for valid, missing, and malformed inputs", () => {
    expect(parsePostHogConfig(undefined, "https://us.i.posthog.com")).toBeNull();
    expect(parsePostHogConfig("phc_abc", undefined)).toBeNull();
    expect(parsePostHogConfig("phc abc", "https://us.i.posthog.com")).toBeNull();
    expect(parsePostHogConfig("phc_abc", "not-a-url")).toBeNull();
    expect(parsePostHogConfig("phc_abc", "javascript:alert(1)")).toBeNull();
    expect(
      parsePostHogConfig("phc_abc", "https://us.i.posthog.com; evil"),
    ).toBeNull();
    expect(parsePostHogConfig("phc_abc", "http://us.i.posthog.com")).toBeNull();

    expect(
      parsePostHogConfig("phc_abc", "https://us.i.posthog.com/path?x=1"),
    ).toEqual({
      token: "phc_abc",
      host: "https://us.i.posthog.com",
      assetOrigin: "https://us-assets.i.posthog.com",
    });

    expect(getPostHogCspSources("https://eu.i.posthog.com/")).toEqual({
      valid: true,
      ingestOrigin: "https://eu.i.posthog.com",
      assetOrigin: "https://eu-assets.i.posthog.com",
      scriptSources: ["https://eu-assets.i.posthog.com"],
      connectSources: [
        "https://eu.i.posthog.com",
        "https://eu-assets.i.posthog.com",
      ],
    });

    expect(getPostHogCspSources("https://metrics.ihyaa.org")).toEqual({
      valid: true,
      ingestOrigin: "https://metrics.ihyaa.org",
      assetOrigin: null,
      scriptSources: [],
      connectSources: ["https://metrics.ihyaa.org"],
    });
  });

  test("scrubs PII properties and URL query strings from PostHog payloads", () => {
    const cleaned = scrubPostHogEvent({
      uuid: "evt-1",
      event: "$identify",
      properties: {
        role: "USER",
        email: "secret@example.test",
        name: "Private Name",
        $current_url: "https://ihyaa.example/verify-email?email=secret@example.test",
        $referrer: "https://ihyaa.example/reset-password?token=abc123",
      },
      $set: {
        email: "secret@example.test",
        name: "Private Name",
        role: "USER",
      },
      $set_once: {
        email: "secret@example.test",
        initial_role: "USER",
      },
    });

    expect(cleaned.properties).toEqual({
      role: "USER",
      $current_url: "https://ihyaa.example/verify-email",
      $referrer: "https://ihyaa.example/reset-password",
    });
    expect(cleaned.$set).toEqual({ role: "USER" });
    expect(cleaned.$set_once).toEqual({ initial_role: "USER" });
    expect(
      sanitizePostHogProperties({
        body: "chat secret",
        message: "hello",
        conversation_type: "dm",
      }),
    ).toEqual({ conversation_type: "dm" });
  });

  test("logBookingCreated flushes OTLP log payload before resolving (serverless safe)", async () => {
    const prevToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
    const prevHost = process.env.NEXT_PUBLIC_POSTHOG_HOST;
    const received: Array<{ path: string; auth: string | undefined; body: string }> =
      [];

    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.on("end", () => {
        received.push({
          path: req.url ?? "",
          auth: req.headers.authorization,
          body: Buffer.concat(chunks).toString("utf8"),
        });
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json");
        res.end("{}");
      });
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;

    try {
      __resetPostHogLoggerForTest();
      process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN = "phc_local_test_token";
      process.env.NEXT_PUBLIC_POSTHOG_HOST = `http://127.0.0.1:${port}`;

      await logBookingCreated({
        bookingStatus: "CONFIRMED",
        eventId: "evt_123",
      });

      expect(received.length).toBeGreaterThanOrEqual(1);
      expect(received[0]?.path).toBe("/i/v1/logs");
      expect(received[0]?.auth).toBe("Bearer phc_local_test_token");
      expect(received[0]?.body).toContain("Authenticated booking created");
      expect(received[0]?.body).not.toContain("@example");
    } finally {
      __resetPostHogLoggerForTest();
      if (prevToken === undefined) {
        delete process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
      } else {
        process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN = prevToken;
      }
      if (prevHost === undefined) {
        delete process.env.NEXT_PUBLIC_POSTHOG_HOST;
      } else {
        process.env.NEXT_PUBLIC_POSTHOG_HOST = prevHost;
      }
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  test("browser never emits PII, never loads session replay, and only emits chat_message_sent after server acceptance", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    assertDevBranchDatabase();

    const context = await browser.newContext({
      userAgent:
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    });
    const page = await context.newPage();

    const capturedRequests: Array<{ url: string; body: string }> = [];
    const uninitWarnings: string[] = [];

    page.on("console", (msg) => {
      const text = msg.text();
      if (
        text.includes("uninitializedWarning") ||
        text.includes("without calling posthog.init")
      ) {
        uninitWarnings.push(text);
      }
    });

    await context.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => false });
      Object.defineProperty(navigator, "userAgentData", { get: () => undefined });
      (window as unknown as { __csp?: string[] }).__csp = [];
      document.addEventListener("securitypolicyviolation", (ev) => {
        (window as unknown as { __csp?: string[] }).__csp?.push(
          `${ev.violatedDirective}:${ev.blockedURI}`,
        );
      });
    });

    await page.route(/posthog\.com/i, async (route) => {
      const req = route.request();
      const url = req.url();
      const decodedBody = decodePostHogBody(req.postDataBuffer(), url);
      capturedRequests.push({ url, body: decodedBody });

      if (url.includes("/array/") && url.includes("/config")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            sessionRecording: { endpoint: "/s/" },
            autocapture_opt_out: false,
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ status: 1 }),
      });
    });

    const prevChatSetting = await prisma.systemSetting.findUnique({
      where: { key: "chatEnabled" },
      select: { value: true },
    });
    await prisma.systemSetting.upsert({
      where: { key: "chatEnabled" },
      update: { value: "true" },
      create: { key: "chatEnabled", value: "true" },
    });

    const password = createRuntimeTestPassword();
    const bcrypt = await import("bcryptjs");
    const passwordHash = await bcrypt.hash(password, 10);
    const ts = Date.now();
    const emailA = `posthog-a-${ts}@example.test`;
    const emailB = `posthog-b-${ts}@example.test`;
    const userNameA = "PostHog Privacy User A";

    const [userA, userB] = await Promise.all([
      prisma.user.create({
        data: {
          email: emailA,
          name: userNameA,
          passwordHash,
          role: "USER",
          emailVerified: new Date(),
          onboardingCompletedAt: new Date(),
          termsAcceptedAt: new Date(),
          termsVersion: "2026-10-11",
          chatTermsAcceptedAt: new Date(),
          city: "Rabat",
          age: 24,
          locale: "en",
          theme: "light",
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          email: emailB,
          name: "PostHog Privacy User B",
          passwordHash,
          role: "USER",
          emailVerified: new Date(),
          onboardingCompletedAt: new Date(),
          termsAcceptedAt: new Date(),
          termsVersion: "2026-10-11",
          chatTermsAcceptedAt: new Date(),
          city: "Rabat",
          age: 24,
          locale: "en",
          theme: "light",
        },
        select: { id: true },
      }),
    ]);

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
      select: { id: true },
    });

    try {
      await page.goto("/login", { waitUntil: "domcontentloaded" });
      await page.locator('[data-testid="login-email-input"]').fill(emailA);
      await page.locator('[data-testid="login-password-input"]').fill(password);
      await page.locator('[data-testid="login-submit-btn"]').click();
      await page.waitForURL((u) => !u.pathname.includes("/login"), {
        timeout: 45_000,
        waitUntil: "domcontentloaded",
      });
      await page.waitForTimeout(800);

      await page.goto(`/messages?c=${encodeURIComponent(dm.id)}`, {
        waitUntil: "domcontentloaded",
      });
      await page.waitForSelector('[data-testid="chat-composer-input"]', {
        timeout: 20_000,
      });

      // 1) Simulate server failure on POST /api/chat/messages -> must NOT emit chat_message_sent
      let failNext = true;
      await page.route("**/api/chat/messages", async (route) => {
        if (route.request().method() === "POST" && failNext) {
          failNext = false;
          await route.fulfill({
            status: 400,
            contentType: "application/json",
            body: JSON.stringify({ error: "Simulated rejection" }),
          });
          return;
        }
        await route.continue();
      });

      const countBeforeFailedSend = capturedRequests.filter((r) =>
        r.body.includes("chat_message_sent"),
      ).length;

      await page
        .locator('[data-testid="chat-composer-input"]')
        .fill("fail message test");
      await page.locator('[data-testid="chat-send-btn"]').click();
      await expect(page.locator('[data-testid^="msg-retry-"]').first()).toBeVisible({
        timeout: 15_000,
      });

      const countAfterFailedSend = capturedRequests.filter((r) =>
        r.body.includes("chat_message_sent"),
      ).length;
      expect(countAfterFailedSend).toBe(countBeforeFailedSend);

      // 2) Send an accepted message -> if PostHog configured in build, chat_message_sent emits once
      const isConfigured = Boolean(
        process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN &&
          process.env.NEXT_PUBLIC_POSTHOG_HOST,
      );

      const acceptedPromise = page.waitForResponse(
        (res) =>
          res.url().includes("/api/chat/messages") &&
          res.request().method() === "POST",
        { timeout: 20_000 },
      );
      await page
        .locator('[data-testid="chat-composer-input"]')
        .fill("accepted message test");
      await page.locator('[data-testid="chat-send-btn"]').click();
      const acceptedRes = await acceptedPromise;
      expect(acceptedRes.status()).toBeLessThan(400);
      await expect(
        page.locator('[data-testid^="msg-bubble-"]', {
          hasText: "accepted message test",
        }),
      ).toBeVisible({
        timeout: 15_000,
      });

      if (isConfigured) {
        const loginEvents = capturedRequests.filter((r) =>
          r.body.includes("user_logged_in"),
        );
        expect(loginEvents.length).toBeGreaterThanOrEqual(1);
        expect(loginEvents[0]?.body).toContain('"method":"credentials"');

        const identifyEvents = capturedRequests.filter((r) =>
          r.body.includes('"$identify"'),
        );
        expect(identifyEvents.length).toBeGreaterThanOrEqual(1);
        expect(identifyEvents[0]?.body).toContain(`"${userA.id}"`);
        expect(identifyEvents[0]?.body).toContain('"role":"USER"');

        await expect
          .poll(
            () =>
              capturedRequests.filter((r) =>
                r.body.includes("chat_message_sent"),
              ).length,
            { timeout: 8_000 },
          )
          .toBe(1);
        const sentEvents = capturedRequests.filter((r) =>
          r.body.includes("chat_message_sent"),
        );
        expect(sentEvents[0]?.body).toContain('"conversation_type":"dm"');
      } else {
        await page.waitForTimeout(800);
        expect(capturedRequests).toEqual([]);
      }

      // 3) No PII, no session recording requests, no CSP violations, no uninitialized warnings
      for (const req of capturedRequests) {
        expect(req.url).not.toContain("recorder");
        expect(req.url).not.toMatch(/\/s\/?(\?|$)/);
        expect(req.body).not.toContain(emailA);
        expect(req.body).not.toContain(userNameA);
        expect(req.body).not.toContain("accepted message test");
        expect(req.body).not.toContain("fail message test");
      }

      const pageCsp = await page.evaluate(
        () => (window as unknown as { __csp?: string[] }).__csp ?? [],
      );
      expect(pageCsp).toEqual([]);
      expect(uninitWarnings).toEqual([]);
    } finally {
      await context.close();
      await prisma.message.deleteMany({ where: { conversationId: dm.id } });
      await prisma.conversationMember.deleteMany({
        where: { conversationId: dm.id },
      });
      await prisma.conversation.deleteMany({ where: { id: dm.id } });
      await removeSyntheticUser(userA.id);
      await removeSyntheticUser(userB.id);
      if (prevChatSetting === null) {
        await prisma.systemSetting.deleteMany({ where: { key: "chatEnabled" } });
      } else {
        await prisma.systemSetting.upsert({
          where: { key: "chatEnabled" },
          update: { value: prevChatSetting.value },
          create: { key: "chatEnabled", value: prevChatSetting.value },
        });
      }
    }
  });
});
