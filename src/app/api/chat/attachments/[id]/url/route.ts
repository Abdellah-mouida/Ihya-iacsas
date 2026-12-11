import { NextResponse } from "next/server";
import { ChatServiceError } from "@/lib/chat/friends";
import { requireChatActor } from "@/lib/chat/guards";
import { getSignedChatAttachmentUrlForUser } from "@/lib/chat/attachments";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authResult = await requireChatActor({ requireTerms: true });
  if (!authResult.ok) return authResult.response;

  const { id } = await context.params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const variant = searchParams.get("variant") === "thumb" ? "thumb" : "full";

  try {
    const result = await getSignedChatAttachmentUrlForUser({
      userId: authResult.user.id,
      attachmentId: id,
      variant,
    });
    return NextResponse.json(result, {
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
      { error: "Failed to resolve attachment URL" },
      { status: 500 },
    );
  }
}
