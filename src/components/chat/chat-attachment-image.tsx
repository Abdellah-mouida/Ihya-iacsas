"use client";

import { useEffect, useState, type MouseEvent, type PointerEvent } from "react";
import { ImageOff, Loader2 } from "lucide-react";
import { SmoothImage } from "@/components/common/smooth-image";
import { useLocale } from "@/i18n/locale-provider";
import { cn } from "@/lib/utils";
import type { ChatMessageAttachmentItem } from "./chat-types";

interface CachedSignedUrl {
  url: string;
  expiresAtMs: number;
}

const signedUrlCache = new Map<string, CachedSignedUrl>();
const inflightUrlRequests = new Map<string, Promise<string | null>>();

export async function fetchSignedAttachmentUrl(
  attachmentId: string,
  variant: "thumb" | "full",
): Promise<string | null> {
  const cacheKey = `${attachmentId}:${variant}`;
  const cached = signedUrlCache.get(cacheKey);
  if (cached && cached.expiresAtMs - 60_000 > Date.now()) {
    return cached.url;
  }

  let pending = inflightUrlRequests.get(cacheKey);
  if (!pending) {
    pending = (async () => {
      try {
        const res = await fetch(
          `/api/chat/attachments/${encodeURIComponent(attachmentId)}/url?variant=${variant}`,
          { cache: "no-store" },
        );
        if (!res.ok) return null;
        const data = (await res.json()) as {
          url?: string;
          expiresAt?: string;
        };
        if (!data.url) return null;
        const expiresAtMs = data.expiresAt
          ? new Date(data.expiresAt).getTime()
          : Date.now() + 9 * 60_000;
        signedUrlCache.set(cacheKey, { url: data.url, expiresAtMs });
        return data.url;
      } catch {
        return null;
      } finally {
        inflightUrlRequests.delete(cacheKey);
      }
    })();
    inflightUrlRequests.set(cacheKey, pending);
  }

  return pending;
}

export function ChatAttachmentImage({
  attachment,
  caption,
  own,
  onTriggerPointerDown,
  onOpenZoom,
}: {
  attachment: ChatMessageAttachmentItem;
  caption?: string;
  own: boolean;
  onTriggerPointerDown: (e: PointerEvent<HTMLElement>) => void;
  onOpenZoom: (
    attachment: ChatMessageAttachmentItem,
    thumbOrPreviewUrl: string,
    caption: string | undefined,
    e: MouseEvent<HTMLElement>,
  ) => void;
}) {
  const { t } = useLocale();
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(() => {
    const cached = signedUrlCache.get(`${attachment.id}:thumb`);
    if (cached && cached.expiresAtMs - 60_000 > Date.now()) {
      return cached.url;
    }
    return null;
  });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (attachment.previewUrl) return;
    let active = true;
    void fetchSignedAttachmentUrl(attachment.id, "thumb").then((url) => {
      if (!active) return;
      if (url) {
        setResolvedUrl(url);
        setFailed(false);
      } else {
        setFailed(true);
      }
    });
    return () => {
      active = false;
    };
  }, [attachment.id, attachment.previewUrl]);

  const displayUrl = attachment.previewUrl ?? resolvedUrl;
  const safeWidth = Math.max(1, attachment.width);
  const safeHeight = Math.max(1, attachment.height);
  const altText = caption?.trim() || t("chat.photoPreview");

  return (
    <button
      type="button"
      data-testid={`chat-attachment-btn-${attachment.id}`}
      onPointerDown={onTriggerPointerDown}
      onClick={(e) => {
        if (!displayUrl) return;
        onOpenZoom(attachment, displayUrl, caption, e);
      }}
      disabled={!displayUrl}
      aria-label={t("chat.attachmentOpenZoom")}
      style={{
        aspectRatio: `${safeWidth} / ${safeHeight}`,
      }}
      className={cn(
        "group/img relative block w-full max-w-[min(100%,260px)] max-h-72 overflow-hidden rounded-xl border text-start transition-transform active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        own
          ? "border-primary-foreground/20 bg-primary-foreground/10"
          : "border-border/60 bg-muted/40",
      )}
    >
      {displayUrl ? (
        <SmoothImage
          src={displayUrl}
          alt={altText}
          width={safeWidth}
          height={safeHeight}
          unoptimized
          data-testid={`chat-attachment-img-${attachment.id}`}
          containerClassName="h-full w-full"
          className="h-full w-full object-cover transition-transform duration-200 group-hover/img:scale-[1.02]"
        />
      ) : failed ? (
        <div className="flex h-36 w-full items-center justify-center text-muted-foreground">
          <ImageOff className="size-5" aria-hidden="true" />
        </div>
      ) : (
        <div className="flex h-36 w-full items-center justify-center text-muted-foreground">
          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
        </div>
      )}
    </button>
  );
}
