import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { deleteAuthenticatedCloudinaryAssets } from "../src/lib/cloudinary";
import { prisma } from "../src/lib/prisma";
import { loginAs } from "./helpers/admin-auth";
import { assertDevBranchDatabase } from "./helpers/dev-guard";
import { createRuntimeTestPassword } from "./helpers/synthetic-user";

assertDevBranchDatabase("Chat Attachments T3b Web UI tests");

test.describe("T3b: Web Chat Image Attachments UI (RTL + 320px + PhotoZoom)", () => {
  test.describe.configure({ timeout: 180_000 });
  const createdUserIds: string[] = [];
  const createdConvIds: string[] = [];
  const cloudinaryIds: string[] = [];

  test.afterAll(async () => {
    test.setTimeout(120_000);
    await Promise.all([
      cloudinaryIds.length > 0
        ? deleteAuthenticatedCloudinaryAssets(cloudinaryIds).catch(() => {})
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

  test("hides attach button in public chat; uploads, previews, removes, sends, zooms, and fits 320px RTL in DM", async ({
    page,
  }) => {
    await prisma.systemSetting.upsert({
      where: { key: "chatEnabled" },
      update: { value: "true" },
      create: { key: "chatEnabled", value: "true" },
    });

    const suffix = randomBytes(5).toString("hex");
    const password = createRuntimeTestPassword();
    const passwordHash = await bcrypt.hash(password, 4);

    const [userA, userB] = await Promise.all([
      prisma.user.create({
        data: {
          name: `UiUserA ${suffix}`,
          email: `att.ui.a.${suffix}@example.test`,
          locale: "ar",
          passwordHash,
          emailVerified: new Date(),
          onboardingCompletedAt: new Date(),
          chatTermsAcceptedAt: new Date(),
          termsAcceptedAt: new Date(),
          termsVersion: "2026-04",
          sessionVersion: 1,
        },
        select: { id: true, email: true, name: true },
      }),
      prisma.user.create({
        data: {
          name: `UiUserB ${suffix}`,
          email: `att.ui.b.${suffix}@example.test`,
          locale: "ar",
          passwordHash,
          emailVerified: new Date(),
          onboardingCompletedAt: new Date(),
          chatTermsAcceptedAt: new Date(),
          termsAcceptedAt: new Date(),
          termsVersion: "2026-04",
          sessionVersion: 1,
        },
        select: { id: true, email: true, name: true },
      }),
    ]);
    createdUserIds.push(userA.id, userB.id);

    const pairKey = [userA.id, userB.id].sort().join(":");
    await prisma.friendship.create({
      data: {
        pairKey,
        requesterId: userA.id,
        addresseeId: userB.id,
        status: "ACCEPTED",
        respondedAt: new Date(),
      },
    });

    const dm = await prisma.conversation.create({
      data: {
        type: "DM",
        dmPairKey: pairKey,
        memberCap: 2,
        members: {
          create: [
            { userId: userA.id, role: "MEMBER" },
            { userId: userB.id, role: "MEMBER" },
          ],
        },
      },
      select: { id: true },
    });
    createdConvIds.push(dm.id);

    await page.setViewportSize({ width: 320, height: 680 });
    await loginAs(page, { email: userA.email!, password }, "/chat");

    // Public chat must NOT have attach button
    await expect(page.getByTestId("chat-composer-input")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByTestId("chat-attach-btn")).toHaveCount(0);

    // Navigate to private DM at 320px RTL
    await page.goto(`/messages?tab=friends&conversation=${dm.id}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByTestId("chat-attach-btn")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    const pngBuffer = await sharp({
      create: {
        width: 160,
        height: 120,
        channels: 3,
        background: { r: 28, g: 110, b: 84 },
      },
    })
      .png()
      .toBuffer();

    // Select file, wait for upload chip, test remove
    await page.getByTestId("chat-attach-input").setInputFiles({
      name: "first.png",
      mimeType: "image/png",
      buffer: pngBuffer,
    });
    await expect(page.getByTestId("chat-attachment-chip-0")).toBeVisible();
    await expect(page.getByTestId("chat-send-btn")).toBeEnabled({
      timeout: 25_000,
    });
    await page.getByTestId("chat-attachment-remove-0").click();
    await expect(page.getByTestId("chat-attachment-chips")).toHaveCount(0);

    // Select file again, add caption, send
    await page.getByTestId("chat-attach-input").setInputFiles({
      name: "second.png",
      mimeType: "image/png",
      buffer: pngBuffer,
    });
    await expect(page.getByTestId("chat-send-btn")).toBeEnabled({
      timeout: 25_000,
    });
    await page.getByTestId("chat-composer-input").fill("صورة تجربة 320");
    await page.getByTestId("chat-send-btn").click();

    // Verify rendered bubble image, caption, timestamp, and zero horizontal overflow at 320px
    await expect(page.getByText("صورة تجربة 320")).toBeVisible({
      timeout: 20_000,
    });
    const attImg = page.locator('[data-testid^="chat-attachment-img-"]').first();
    await expect(attImg).toBeVisible({ timeout: 20_000 });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);

    // Tap attachment to open PhotoZoom modal
    const attBtn = page.locator('[data-testid^="chat-attachment-btn-"]').first();
    await attBtn.click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Record created Cloudinary IDs for cleanup
    const atts = await prisma.messageAttachment.findMany({
      where: { conversationId: dm.id },
      select: { cloudinaryPublicId: true, thumbPublicId: true },
    });
    for (const a of atts) {
      cloudinaryIds.push(a.cloudinaryPublicId);
      if (a.thumbPublicId) cloudinaryIds.push(a.thumbPublicId);
    }
  });
});
