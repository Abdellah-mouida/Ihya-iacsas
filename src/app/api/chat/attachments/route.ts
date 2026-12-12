import { NextResponse } from "next/server";
import { ChatServiceError } from "@/lib/chat/friends";
import { requireChatActor } from "@/lib/chat/guards";
import {
  MAX_CHAT_ATTACHMENT_BYTES,
  uploadChatAttachment,
} from "@/lib/chat/attachments";

export async function POST(request: Request) {
  const authResult = await requireChatActor({ requireTerms: true });
  if (!authResult.ok) return authResult.response;

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_CHAT_ATTACHMENT_BYTES + 128 * 1024
  ) {
    return NextResponse.json(
      { error: "Image exceeds 4MB limit", code: "PAYLOAD_TOO_LARGE" },
      { status: 413 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid multipart form data", code: "INVALID_FORM_DATA" },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  const conversationId = formData.get("conversationId");

  if (typeof conversationId !== "string" || !conversationId.trim() || conversationId.trim().length > 64) {
    return NextResponse.json(
      { error: "Valid conversationId is required", code: "INVALID_CONVERSATION" },
      { status: 400 },
    );
  }
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json(
      { error: "Choose a JPG, PNG, or WebP image", code: "INVALID_IMAGE" },
      { status: 400 },
    );
  }
  if (file.size > MAX_CHAT_ATTACHMENT_BYTES) {
    return NextResponse.json(
      { error: "Image exceeds 4MB limit", code: "PAYLOAD_TOO_LARGE" },
      { status: 413 },
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadChatAttachment({
      userId: authResult.user.id,
      conversationId: conversationId.trim(),
      fileBuffer: buffer,
      actorName: authResult.user.name,
      actorRole: authResult.user.role,
    });
    return NextResponse.json(result, {
      status: 201,
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (err) {
    if (err instanceof ChatServiceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status },
      );
    }
    return NextResponse.json(
      { error: "Failed to upload attachment" },
      { status: 500 },
    );
  }
}
