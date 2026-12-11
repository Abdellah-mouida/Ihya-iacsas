export interface ChatAttachmentMeta {
  id: string;
  kind: "image";
  mime: string;
  width: number;
  height: number;
  size: number;
}

interface EncodedMessageEnvelope {
  __ihyaaMsg: 1;
  text: string;
  attachments: ChatAttachmentMeta[];
}

export function encodeEncryptedMessagePayload(
  text: string,
  attachments?: ChatAttachmentMeta[],
): string {
  if (!attachments || attachments.length === 0) {
    return text;
  }
  const envelope: EncodedMessageEnvelope = {
    __ihyaaMsg: 1,
    text,
    attachments,
  };
  return JSON.stringify(envelope);
}

export function decodeEncryptedMessagePayload(plaintext: string): {
  body: string;
  attachments: ChatAttachmentMeta[];
} {
  if (!plaintext) {
    return { body: "", attachments: [] };
  }
  if (!plaintext.startsWith("{") || !plaintext.includes('"__ihyaaMsg":1')) {
    return { body: plaintext, attachments: [] };
  }

  try {
    const parsed = JSON.parse(plaintext) as Partial<EncodedMessageEnvelope>;
    if (
      parsed &&
      parsed.__ihyaaMsg === 1 &&
      typeof parsed.text === "string" &&
      Array.isArray(parsed.attachments)
    ) {
      const attachments: ChatAttachmentMeta[] = parsed.attachments
        .filter(
          (a): a is ChatAttachmentMeta =>
            Boolean(a) &&
            typeof a === "object" &&
            typeof a.id === "string" &&
            a.id.length > 0 &&
            a.kind === "image" &&
            typeof a.mime === "string" &&
            typeof a.width === "number" &&
            typeof a.height === "number" &&
            typeof a.size === "number",
        )
        .map((a) => ({
          id: a.id,
          kind: "image" as const,
          mime: a.mime,
          width: a.width,
          height: a.height,
          size: a.size,
        }));
      return {
        body: parsed.text,
        attachments,
      };
    }
  } catch {
    // Legacy plaintext fallback
  }

  return { body: plaintext, attachments: [] };
}
