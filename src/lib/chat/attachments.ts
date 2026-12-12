import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { logActivity } from "@/lib/audit";
import {
  deleteAuthenticatedCloudinaryAssets,
  getSignedAuthenticatedImageUrl,
  uploadAuthenticatedBufferToCloudinary,
} from "@/lib/cloudinary";
import { prisma } from "@/lib/prisma";
import { scheduleBackgroundPush } from "@/lib/push";
import { checkRateLimit } from "@/lib/rate-limit";
import { ChatServiceError } from "./friends";
import type { ChatAttachmentMeta } from "./message-payload";
import { canUserAccessConversation } from "./realtime/channels";

export const MAX_CHAT_ATTACHMENT_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel body limit)
export const MAX_CHAT_ATTACHMENTS_PER_MESSAGE = 4;
export const CHAT_ATTACHMENT_LONG_SIDE = 1920;
export const CHAT_ATTACHMENT_THUMB_SIDE = 480;
export const CHAT_ATTACHMENT_URL_TTL_SECONDS = 10 * 60; // 10 minutes
export const ORPHAN_ATTACHMENT_MAX_AGE_MS = 60 * 60 * 1000; // 1 hour

export function isChatAttachmentsEnabled(): boolean {
  return process.env.CHAT_ATTACHMENTS_ENABLED !== "false";
}

export function isPublicChatAttachmentsEnabled(): boolean {
  return process.env.CHAT_PUBLIC_ATTACHMENTS === "true";
}

export type AllowedChatImageMime = "image/jpeg" | "image/png" | "image/webp";

export function detectAllowedChatImageMime(
  buf: Buffer,
): AllowedChatImageMime | null {
  if (!buf || buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export interface ProcessedChatImage {
  fullBuffer: Buffer;
  thumbBuffer: Buffer;
  width: number;
  height: number;
  size: number;
  mime: "image/webp";
}

/**
 * Validates and re-encodes an uploaded image into full (<=1920px) + thumb (<=480px) WebP buffers.
 * Auto-orients via EXIF first, then strips all metadata (EXIF, GPS, XMP, IPTC, ICC).
 */
export async function processChatAttachmentImage(
  input: Buffer,
): Promise<ProcessedChatImage> {
  if (!input || input.length === 0) {
    throw new ChatServiceError("Image file is required", 400, "EMPTY_FILE");
  }
  if (input.length > MAX_CHAT_ATTACHMENT_BYTES) {
    throw new ChatServiceError(
      "Image exceeds 4MB limit",
      413,
      "PAYLOAD_TOO_LARGE",
    );
  }

  const detectedMime = detectAllowedChatImageMime(input);
  if (!detectedMime) {
    throw new ChatServiceError(
      "Only JPEG, PNG, and WebP images are supported",
      400,
      "UNSUPPORTED_MEDIA_TYPE",
    );
  }

  try {
    const meta = await sharp(input, {
      failOn: "error",
      limitInputPixels: 25_000_000,
    }).metadata();

    if (
      !meta.format ||
      !["jpeg", "png", "webp"].includes(meta.format) ||
      !meta.width ||
      !meta.height ||
      meta.width < 1 ||
      meta.height < 1
    ) {
      throw new ChatServiceError(
        "Invalid or corrupted image file",
        400,
        "INVALID_IMAGE",
      );
    }

    const [fullRes, thumbRes] = await Promise.all([
      sharp(input, { failOn: "error", limitInputPixels: 25_000_000 })
        .rotate()
        .resize({
          width: CHAT_ATTACHMENT_LONG_SIDE,
          height: CHAT_ATTACHMENT_LONG_SIDE,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 84 })
        .toBuffer({ resolveWithObject: true }),
      sharp(input, { failOn: "error", limitInputPixels: 25_000_000 })
        .rotate()
        .resize({
          width: CHAT_ATTACHMENT_THUMB_SIDE,
          height: CHAT_ATTACHMENT_THUMB_SIDE,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 78 })
        .toBuffer({ resolveWithObject: true }),
    ]);

    return {
      fullBuffer: fullRes.data,
      thumbBuffer: thumbRes.data,
      width: fullRes.info.width,
      height: fullRes.info.height,
      size: fullRes.info.size,
      mime: "image/webp",
    };
  } catch (err) {
    if (err instanceof ChatServiceError) throw err;
    throw new ChatServiceError(
      "Invalid or corrupted image file",
      400,
      "INVALID_IMAGE",
    );
  }
}

export type ChatAttachmentUploaderFn = (
  buffer: Buffer,
  options: { publicId: string; mime?: string },
) => Promise<{ public_id: string; bytes: number; width: number; height: number }>;

export async function cleanupOrphanedAttachments(
  limit = 20,
  now = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - ORPHAN_ATTACHMENT_MAX_AGE_MS);
  const orphans = await prisma.messageAttachment.findMany({
    where: {
      messageId: null,
      deletedAt: null,
      createdAt: { lt: cutoff },
    },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: {
      id: true,
      cloudinaryPublicId: true,
      thumbPublicId: true,
    },
  });

  if (orphans.length === 0) return 0;

  const publicIds = orphans.flatMap((o) =>
    [o.cloudinaryPublicId, o.thumbPublicId].filter((v): v is string => Boolean(v)),
  );
  await deleteAuthenticatedCloudinaryAssets(publicIds);

  const deleted = await prisma.messageAttachment.deleteMany({
    where: {
      id: { in: orphans.map((o) => o.id) },
      messageId: null,
    },
  });
  return deleted.count;
}

export async function uploadChatAttachment(
  params: {
    userId: string;
    conversationId: string;
    fileBuffer: Buffer;
    actorName?: string | null;
    actorEmail?: string | null;
    actorRole?: string | null;
  },
  deps?: {
    uploadFn?: ChatAttachmentUploaderFn;
    skipBackgroundOrphanCleanup?: boolean;
  },
): Promise<{ attachment: ChatAttachmentMeta }> {
  if (!isChatAttachmentsEnabled()) {
    throw new ChatServiceError(
      "Chat attachments are currently disabled",
      403,
      "ATTACHMENTS_DISABLED",
    );
  }

  const access = await canUserAccessConversation(
    params.userId,
    params.conversationId,
  );
  if (!access.ok) {
    throw new ChatServiceError("Conversation not found", 404, "NOT_FOUND");
  }

  if (access.conversationType === "PUBLIC" && !isPublicChatAttachmentsEnabled()) {
    throw new ChatServiceError(
      "Attachments are disabled in the public chat",
      403,
      "PUBLIC_ATTACHMENTS_DISABLED",
    );
  }

  const rl = await checkRateLimit(`chat:attach:up:${params.userId}`, 20, 3600);
  if (!rl.allowed) {
    throw new ChatServiceError(
      "Too many attachment uploads. Please wait before uploading again.",
      429,
      "RATE_LIMITED",
    );
  }

  const processed = await processChatAttachmentImage(params.fileBuffer);
  const attachmentId = `att_${randomUUID().replace(/-/g, "")}`;
  const basePublicId = `chat/${params.conversationId}/${attachmentId}`;
  const thumbPublicIdTarget = `${basePublicId}_thumb`;

  const uploadFn = deps?.uploadFn ?? uploadAuthenticatedBufferToCloudinary;
  const [fullUpload, thumbUpload] = await Promise.all([
    uploadFn(processed.fullBuffer, {
      publicId: basePublicId,
      mime: processed.mime,
    }),
    uploadFn(processed.thumbBuffer, {
      publicId: thumbPublicIdTarget,
      mime: processed.mime,
    }),
  ]);

  const row = await prisma.messageAttachment.create({
    data: {
      id: attachmentId,
      conversationId: params.conversationId,
      uploaderId: params.userId,
      messageId: null,
      cloudinaryPublicId: fullUpload.public_id,
      thumbPublicId: thumbUpload.public_id,
      mime: processed.mime,
      size: processed.size,
      width: processed.width,
      height: processed.height,
    },
    select: {
      id: true,
      mime: true,
      width: true,
      height: true,
      size: true,
    },
  });

  await logActivity({
    actorId: params.userId,
    actorName: params.actorName ?? null,
    actorEmail: params.actorEmail ?? null,
    actorRole: params.actorRole ?? "USER",
    action: "CHAT_ATTACHMENT_UPLOAD",
    targetType: "CHAT_ATTACHMENT",
    targetId: row.id,
    details: {
      conversationId: params.conversationId,
      mime: row.mime,
      width: row.width,
      height: row.height,
      size: row.size,
    },
  });

  if (!deps?.skipBackgroundOrphanCleanup) {
    scheduleBackgroundPush(async () => {
      await cleanupOrphanedAttachments(20);
    });
  }

  return {
    attachment: {
      id: row.id,
      kind: "image",
      mime: row.mime,
      width: row.width,
      height: row.height,
      size: row.size,
    },
  };
}

export async function getSignedChatAttachmentUrlForUser(params: {
  userId: string;
  attachmentId: string;
  variant: "thumb" | "full";
}): Promise<{
  url: string;
  expiresAt: string;
  variant: "thumb" | "full";
  width: number;
  height: number;
  mime: string;
}> {
  const rl = await checkRateLimit(`chat:attach:url:${params.userId}`, 180, 60);
  if (!rl.allowed) {
    throw new ChatServiceError(
      "Too many attachment requests. Please slow down.",
      429,
      "RATE_LIMITED",
    );
  }

  const row = await prisma.messageAttachment.findUnique({
    where: { id: params.attachmentId },
    select: {
      id: true,
      conversationId: true,
      uploaderId: true,
      messageId: true,
      cloudinaryPublicId: true,
      thumbPublicId: true,
      mime: true,
      width: true,
      height: true,
      deletedAt: true,
      message: {
        select: { deletedAt: true },
      },
    },
  });

  if (!row || row.deletedAt || (row.messageId && row.message?.deletedAt)) {
    throw new ChatServiceError("Attachment not found", 404, "NOT_FOUND");
  }

  if (!row.messageId) {
    if (row.uploaderId !== params.userId) {
      throw new ChatServiceError("Attachment not found", 404, "NOT_FOUND");
    }
  } else {
    const access = await canUserAccessConversation(
      params.userId,
      row.conversationId,
    );
    if (!access.ok) {
      throw new ChatServiceError("Attachment not found", 404, "NOT_FOUND");
    }
  }

  const targetPublicId =
    params.variant === "thumb" && row.thumbPublicId
      ? row.thumbPublicId
      : row.cloudinaryPublicId;

  const signed = getSignedAuthenticatedImageUrl(targetPublicId, {
    format: "webp",
    ttlSeconds: CHAT_ATTACHMENT_URL_TTL_SECONDS,
  });

  return {
    url: signed.url,
    expiresAt: signed.expiresAt,
    variant: params.variant,
    width: row.width,
    height: row.height,
    mime: row.mime,
  };
}

export async function deleteAttachmentsForMessageIds(
  messageIds: string[],
): Promise<void> {
  if (messageIds.length === 0) return;

  const rows = await prisma.messageAttachment.findMany({
    where: {
      messageId: { in: messageIds },
      deletedAt: null,
    },
    select: {
      id: true,
      cloudinaryPublicId: true,
      thumbPublicId: true,
    },
  });

  if (rows.length === 0) return;

  await prisma.messageAttachment.updateMany({
    where: { id: { in: rows.map((r) => r.id) } },
    data: { deletedAt: new Date() },
  });

  const publicIds = rows.flatMap((r) =>
    [r.cloudinaryPublicId, r.thumbPublicId].filter((v): v is string => Boolean(v)),
  );
  scheduleBackgroundPush(async () => {
    await deleteAuthenticatedCloudinaryAssets(publicIds);
  });
}

export async function collectAttachmentPublicIdsForConversations(
  conversationIds: string[],
): Promise<string[]> {
  if (conversationIds.length === 0) return [];
  const rows = await prisma.messageAttachment.findMany({
    where: { conversationId: { in: conversationIds } },
    select: { cloudinaryPublicId: true, thumbPublicId: true },
  });
  return rows.flatMap((r) =>
    [r.cloudinaryPublicId, r.thumbPublicId].filter((v): v is string => Boolean(v)),
  );
}
