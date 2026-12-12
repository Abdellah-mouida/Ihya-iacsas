import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import {
  cleanupOrphanedAttachments,
  processChatAttachmentImage,
  uploadChatAttachment,
} from "../src/lib/chat/attachments";
import { decryptMessage, loadKeyringFromEnv } from "../src/lib/chat/crypto-core";
import { decodeEncryptedMessagePayload } from "../src/lib/chat/message-payload";
import { getConversationMessages, sendMessage } from "../src/lib/chat/messages";
import {
  listChatModerationDashboard,
  reportMessage,
} from "../src/lib/chat/moderation";
import { deleteAuthenticatedCloudinaryAssets } from "../src/lib/cloudinary";
import { prisma } from "../src/lib/prisma";
import { deleteUserAccount } from "../src/lib/user-deletion";
import { assertDevBranchDatabase } from "./helpers/dev-guard";

assertDevBranchDatabase("Chat Attachments T3a E2E & Security tests");

function strongPassword(): string {
  return `Att1!${randomBytes(12).toString("base64url")}aA1`;
}

test.describe("T3a: Chat Image Attachments Backend & Security", () => {
  test.describe.configure({ timeout: 180_000 });
  const createdUserIds: string[] = [];
  const createdConvIds: string[] = [];
  const rateLimitKeys: string[] = [];
  const cloudinaryIdsToClean: string[] = [];

  test.afterAll(async () => {
    test.setTimeout(120_000);
    await Promise.all([
      cloudinaryIdsToClean.length > 0
        ? deleteAuthenticatedCloudinaryAssets(cloudinaryIdsToClean).catch(
            () => {},
          )
        : Promise.resolve(),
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

  async function createChatUser(role: "USER" | "ADMIN" = "USER") {
    const suffix = randomBytes(5).toString("hex");
    const email = `att.t3a.${suffix}@example.test`;
    const password = strongPassword();
    const user = await prisma.user.create({
      data: {
        name: `AttUser ${suffix}`,
        email,
        role,
        passwordHash: await bcrypt.hash(password, 4),
        emailVerified: new Date(),
        onboardingCompletedAt: new Date(),
        chatTermsAcceptedAt: new Date(),
        termsAcceptedAt: new Date(),
        termsVersion: "2026-04",
      },
      select: { id: true, name: true, email: true, role: true },
    });
    createdUserIds.push(user.id);
    rateLimitKeys.push(
      `auth_login:${email}`,
      `chat:attach:up:${user.id}`,
      `chat:attach:url:${user.id}`,
      `chat:msg:min:${user.id}`,
    );
    return { ...user, password };
  }

  test("sharp re-encodes to WebP, caps long side <=1920, creates thumb, strips EXIF/GPS, and rejects non-images/oversize", async () => {
    // Create JPEG with EXIF GPS metadata
    const jpegWithExif = await sharp({
      create: {
        width: 2400,
        height: 1200,
        channels: 3,
        background: { r: 30, g: 120, b: 90 },
      },
    })
      .withExif({
        IFD0: { Make: "IhyaaTestCam", Model: "Cam1" },
        IFD3: {
          GPSLatitudeRef: "N",
          GPSLatitude: "33/1 58/1 12/1",
          GPSLongitudeRef: "W",
          GPSLongitude: "6/1 50/1 58/1",
        },
      })
      .jpeg({ quality: 90 })
      .toBuffer();

    const inputMeta = await sharp(jpegWithExif).metadata();
    expect(inputMeta.exif).toBeDefined();

    const processed = await processChatAttachmentImage(jpegWithExif);
    expect(processed.mime).toBe("image/webp");
    expect(processed.width).toBe(1920);
    expect(processed.height).toBe(960);

    const outMeta = await sharp(processed.fullBuffer).metadata();
    expect(outMeta.format).toBe("webp");
    expect(outMeta.exif).toBeUndefined();
    expect(outMeta.xmp).toBeUndefined();
    expect(outMeta.iptc).toBeUndefined();

    const thumbMeta = await sharp(processed.thumbBuffer).metadata();
    expect(thumbMeta.format).toBe("webp");
    expect(thumbMeta.width).toBeLessThanOrEqual(480);
    expect(thumbMeta.height).toBeLessThanOrEqual(480);
    expect(thumbMeta.exif).toBeUndefined();

    // Renamed SVG masquerading as PNG must be rejected
    await expect(
      processChatAttachmentImage(
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'),
      ),
    ).rejects.toMatchObject({ status: 400, code: "UNSUPPORTED_MEDIA_TYPE" });

    // Oversize >4MB rejected
    const oversized = Buffer.alloc(4 * 1024 * 1024 + 10);
    oversized[0] = 0xff;
    oversized[1] = 0xd8;
    oversized[2] = 0xff;
    await expect(processChatAttachmentImage(oversized)).rejects.toMatchObject({
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
    });
  });

  test("enforces membership, public-chat block, reuse isolation, E2EE payload blindness, signed URL, moderation delete, and orphan cleanup", async ({
    request,
  }) => {
    await prisma.systemSetting.upsert({
      where: { key: "chatEnabled" },
      update: { value: "true" },
      create: { key: "chatEnabled", value: "true" },
    });

    const [userA, userB, outsider, admin] = await Promise.all([
      createChatUser("USER"),
      createChatUser("USER"),
      createChatUser("USER"),
      createChatUser("ADMIN"),
    ]);

    const pairAB = [userA.id, userB.id].sort().join(":");
    await prisma.friendship.create({
      data: {
        pairKey: pairAB,
        requesterId: userA.id,
        addresseeId: userB.id,
        status: "ACCEPTED",
        respondedAt: new Date(),
      },
    });

    const [dmAB, roomOther, publicConv] = await Promise.all([
      prisma.conversation.create({
        data: {
          type: "DM",
          dmPairKey: pairAB,
          memberCap: 2,
          members: {
            create: [
              { userId: userA.id, role: "MEMBER" },
              { userId: userB.id, role: "MEMBER" },
            ],
          },
        },
        select: { id: true },
      }),
      prisma.conversation.create({
        data: {
          type: "ROOM",
          name: "Other Room",
          ownerId: userA.id,
          members: { create: [{ userId: userA.id, role: "OWNER" }] },
        },
        select: { id: true },
      }),
      prisma.conversation.upsert({
        where: { publicKey: "PUBLIC" },
        update: {},
        create: { type: "PUBLIC", publicKey: "PUBLIC", name: "Public" },
        select: { id: true },
      }),
    ]);
    createdConvIds.push(dmAB.id, roomOther.id);

    const [loginA, loginB, loginOutsider, loginAdmin] = await Promise.all([
      (
        await request.post("/api/v1/auth/login", {
          data: { email: userA.email, password: userA.password },
        })
      ).json(),
      (
        await request.post("/api/v1/auth/login", {
          data: { email: userB.email, password: userB.password },
        })
      ).json(),
      (
        await request.post("/api/v1/auth/login", {
          data: { email: outsider.email, password: outsider.password },
        })
      ).json(),
      (
        await request.post("/api/v1/auth/login", {
          data: { email: admin.email, password: admin.password },
        })
      ).json(),
    ]);

    const tinyPng = await sharp({
      create: {
        width: 64,
        height: 48,
        channels: 3,
        background: { r: 20, g: 80, b: 140 },
      },
    })
      .png()
      .toBuffer();

    // Anonymous upload -> 401
    const anonRes = await request.post("/api/v1/chat/attachments", {
      multipart: {
        conversationId: dmAB.id,
        file: { name: "pic.png", mimeType: "image/png", buffer: tinyPng },
      },
    });
    expect(anonRes.status()).toBe(401);

    // Public chat upload -> 403
    const pubRes = await request.post("/api/v1/chat/attachments", {
      headers: { Authorization: `Bearer ${loginA.accessToken}` },
      multipart: {
        conversationId: publicConv.id,
        file: { name: "pic.png", mimeType: "image/png", buffer: tinyPng },
      },
    });
    expect(pubRes.status()).toBe(403);

    // Non-member upload -> 404
    const outsiderUp = await request.post("/api/v1/chat/attachments", {
      headers: { Authorization: `Bearer ${loginOutsider.accessToken}` },
      multipart: {
        conversationId: dmAB.id,
        file: { name: "pic.png", mimeType: "image/png", buffer: tinyPng },
      },
    });
    expect(outsiderUp.status()).toBe(404);

    // Fake renamed image via HTTP -> 400
    const fakeRes = await request.post("/api/v1/chat/attachments", {
      headers: { Authorization: `Bearer ${loginA.accessToken}` },
      multipart: {
        conversationId: dmAB.id,
        file: {
          name: "fake.jpg",
          mimeType: "image/jpeg",
          buffer: Buffer.from("<html>not an image</html>"),
        },
      },
    });
    expect(fakeRes.status()).toBe(400);

    // Valid HTTP upload by userA to dmAB (authenticated Cloudinary)
    const upRes = await request.post("/api/v1/chat/attachments", {
      headers: { Authorization: `Bearer ${loginA.accessToken}` },
      multipart: {
        conversationId: dmAB.id,
        file: { name: "photo.png", mimeType: "image/png", buffer: tinyPng },
      },
    });
    expect(upRes.status()).toBe(201);
    const upBody = await upRes.json();
    const attId = upBody.attachment.id as string;
    expect(upBody.attachment.kind).toBe("image");
    expect(upBody.attachment.mime).toBe("image/webp");
    expect(upBody.attachment.width).toBe(64);
    expect(upBody.attachment.height).toBe(48);
    expect(JSON.stringify(upBody)).not.toContain("cloudinaryPublicId");

    const attRow = await prisma.messageAttachment.findUnique({
      where: { id: attId },
      select: { cloudinaryPublicId: true, thumbPublicId: true },
    });
    expect(attRow?.cloudinaryPublicId).toContain(`chat/${dmAB.id}/`);
    if (attRow?.cloudinaryPublicId) cloudinaryIdsToClean.push(attRow.cloudinaryPublicId);
    if (attRow?.thumbPublicId) cloudinaryIdsToClean.push(attRow.thumbPublicId);

    // User B cannot attach User A's unattached upload
    await expect(
      sendMessage({
        userId: userB.id,
        conversationId: dmAB.id,
        body: "steal",
        attachmentIds: [attId],
      }),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_ATTACHMENT" });

    // User A cannot attach dmAB's upload to roomOther
    await expect(
      sendMessage({
        userId: userA.id,
        conversationId: roomOther.id,
        body: "cross-conv",
        attachmentIds: [attId],
      }),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_ATTACHMENT" });

    // >4 attachments rejected
    await expect(
      sendMessage({
        userId: userA.id,
        conversationId: dmAB.id,
        body: "",
        attachmentIds: ["a1", "a2", "a3", "a4", "a5"],
      }),
    ).rejects.toMatchObject({ status: 400, code: "TOO_MANY_ATTACHMENTS" });

    // Send message with attachment via HTTP /api/v1/chat/messages
    const sendRes = await request.post("/api/v1/chat/messages", {
      headers: { Authorization: `Bearer ${loginA.accessToken}` },
      data: {
        conversationId: dmAB.id,
        body: "Secret caption",
        attachmentIds: [attId],
      },
    });
    expect(sendRes.status()).toBe(201);
    const sendBody = await sendRes.json();
    expect(sendBody.message.body).toBe("Secret caption");
    expect(sendBody.message.attachments).toHaveLength(1);
    expect(sendBody.message.attachments[0].id).toBe(attId);

    // Wire mode contains ONLY ciphertext + nonce, NO plaintext body or attachment ID
    const wirePage = await getConversationMessages({
      userId: userB.id,
      conversationId: dmAB.id,
      wire: true,
    });
    const wireStr = JSON.stringify(wirePage.wireMessages);
    expect(wireStr).not.toContain("Secret caption");
    expect(wireStr).not.toContain(attId);
    expect(wireStr).not.toContain("cloudinary");

    // Verify wire ciphertext decrypts cleanly via decodeEncryptedMessagePayload
    const keyring = loadKeyringFromEnv();
    const wireMsg = wirePage.wireMessages![0]!;
    const rawDecrypted = decryptMessage(
      {
        ciphertext: wireMsg.ciphertext,
        nonce: wireMsg.nonce,
        keyVersion: wireMsg.keyVersion,
        keyEpoch: wireMsg.keyEpoch,
        conversationId: dmAB.id,
        messageId: wireMsg.id,
        senderId: wireMsg.senderId ?? "",
      },
      keyring,
    );
    const decoded = decodeEncryptedMessagePayload(rawDecrypted);
    expect(decoded.body).toBe("Secret caption");
    expect(decoded.attachments[0]?.id).toBe(attId);

    // Signed URL: outsider gets generic 404 (same as unknown ID)
    const outsiderUrlRes = await request.get(
      `/api/v1/chat/attachments/${attId}/url?variant=thumb`,
      { headers: { Authorization: `Bearer ${loginOutsider.accessToken}` } },
    );
    const unknownUrlRes = await request.get(
      `/api/v1/chat/attachments/att_does_not_exist/url`,
      { headers: { Authorization: `Bearer ${loginOutsider.accessToken}` } },
    );
    expect(outsiderUrlRes.status()).toBe(404);
    expect(unknownUrlRes.status()).toBe(404);
    expect(await outsiderUrlRes.json()).toEqual(await unknownUrlRes.json());

    // Member B gets signed URL with 10-min expiry
    const memberUrlRes = await request.get(
      `/api/v1/chat/attachments/${attId}/url?variant=full`,
      { headers: { Authorization: `Bearer ${loginB.accessToken}` } },
    );
    expect(memberUrlRes.status()).toBe(200);
    const urlData = await memberUrlRes.json();
    expect(urlData.url).toContain("expires_at=");
    expect(urlData.url).toContain("signature=");
    expect(new Date(urlData.expiresAt).getTime()).toBeGreaterThan(Date.now() + 5 * 60_000);

    // Report snapshots attachment ID; moderation deletes attachment + writes audit log
    await reportMessage({
      reporterId: userB.id,
      messageId: sendBody.message.id,
      reason: "Inappropriate test photo",
    });
    const modDash = await listChatModerationDashboard({ status: "OPEN" });
    const rep = modDash.reports.find((r) => r.messageId === sendBody.message.id);
    expect(rep?.snapshotBody).toBe("Secret caption");
    expect(rep?.snapshotAttachments.map((a) => a.id)).toContain(attId);

    const modDelRes = await request.delete(
      `/api/v1/admin/moderation/attachments/${attId}`,
      {
        headers: { Authorization: `Bearer ${loginAdmin.accessToken}` },
        data: { reason: "Removed in test" },
      },
    );
    expect(modDelRes.status()).toBe(200);

    // After moderation delete, signed URL returns 404
    const afterModUrl = await request.get(
      `/api/v1/chat/attachments/${attId}/url`,
      { headers: { Authorization: `Bearer ${loginB.accessToken}` } },
    );
    expect(afterModUrl.status()).toBe(404);

    // Orphan cleanup removes >1h unattached rows (mocked uploadFn)
    const upMock = await uploadChatAttachment(
      {
        userId: userA.id,
        conversationId: roomOther.id,
        fileBuffer: tinyPng,
      },
      {
        uploadFn: async (_buf, opts) => ({
          public_id: opts.publicId,
          bytes: 100,
          width: 64,
          height: 48,
        }),
        skipBackgroundOrphanCleanup: true,
      },
    );
    await prisma.messageAttachment.update({
      where: { id: upMock.attachment.id },
      data: { createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000) },
    });
    const cleanedCount = await cleanupOrphanedAttachments(10);
    expect(cleanedCount).toBeGreaterThanOrEqual(1);
    expect(
      await prisma.messageAttachment.findUnique({
        where: { id: upMock.attachment.id },
      }),
    ).toBeNull();

    // Account deletion removes user's room attachment
    const roomAtt = await uploadChatAttachment(
      {
        userId: userA.id,
        conversationId: roomOther.id,
        fileBuffer: tinyPng,
      },
      {
        uploadFn: async (_buf, opts) => ({
          public_id: opts.publicId,
          bytes: 100,
          width: 64,
          height: 48,
        }),
        skipBackgroundOrphanCleanup: true,
      },
    );
    await sendMessage({
      userId: userA.id,
      conversationId: roomOther.id,
      body: "",
      attachmentIds: [roomAtt.attachment.id],
    });
    await deleteUserAccount({
      targetUserId: userA.id,
      actorId: admin.id,
      action: "USER_DELETE",
    });
    const roomAttAfterDelete = await prisma.messageAttachment.findUnique({
      where: { id: roomAtt.attachment.id },
    });
    expect(roomAttAfterDelete).toBeNull();
  });
});
