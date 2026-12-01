export interface ConversationHrefInput {
  id?: string | null;
  type?: "PUBLIC" | "ROOM" | "DM" | string | null;
}

/**
 * Canonical app route builder for chat conversations.
 * - PUBLIC -> /chat
 * - ROOM   -> /messages?tab=rooms&conversation=<id>
 * - DM     -> /messages?tab=friends&conversation=<id>
 */
export function conversationHref(
  conversation: ConversationHrefInput | null | undefined,
): string {
  const id = conversation?.id?.trim();
  if (!id || conversation?.type === "PUBLIC") {
    return "/chat";
  }
  const tab = conversation?.type === "ROOM" ? "rooms" : "friends";
  return `/messages?tab=${tab}&conversation=${encodeURIComponent(id)}`;
}
