import { handleCorsPreflight, withV1 } from "@/lib/api/v1/cors";
import { ApiError, jsonOk } from "@/lib/api/v1/errors";
import { requireApiActor } from "@/lib/api/v1/guard";
import {
  MAX_CHAT_ATTACHMENT_BYTES,
  uploadChatAttachment,
} from "@/lib/chat/attachments";

export function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

export async function POST(request: Request) {
  return withV1(request, async () => {
    const actor = await requireApiActor(request, {
      requireChatEnabled: true,
      requireChatTerms: true,
    });

    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_CHAT_ATTACHMENT_BYTES + 128 * 1024
    ) {
      throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Image exceeds 4MB limit.");
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const conversationId = formData.get("conversationId");

    if (typeof conversationId !== "string" || !conversationId.trim() || conversationId.trim().length > 64) {
      throw new ApiError(400, "INVALID_CONVERSATION", "Valid conversationId is required.");
    }
    if (!(file instanceof File) || file.size === 0) {
      throw new ApiError(400, "INVALID_IMAGE", "Choose a JPG, PNG, or WebP image.");
    }
    if (file.size > MAX_CHAT_ATTACHMENT_BYTES) {
      throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Image exceeds 4MB limit.");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadChatAttachment({
      userId: actor.id,
      conversationId: conversationId.trim(),
      fileBuffer: buffer,
      actorName: actor.name,
      actorEmail: actor.email,
      actorRole: actor.role,
    });

    return jsonOk(result, { status: 201 });
  });
}
