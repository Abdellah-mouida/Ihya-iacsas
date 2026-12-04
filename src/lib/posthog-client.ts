import type { CaptureResult, PostHog } from "posthog-js";
import {
  parsePostHogConfig,
  sanitizePostHogProperties,
  type PostHogConfig,
} from "./posthog-config";

const OAUTH_PENDING_KEY = "ihyaa_posthog_oauth_pending";
const OAUTH_PENDING_TTL_MS = 10 * 60 * 1000;

let clientPromise: Promise<PostHog | null> | null = null;
let warnedMissing = false;

export function getClientPostHogConfig(): PostHogConfig | null {
  return parsePostHogConfig(
    process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN,
    process.env.NEXT_PUBLIC_POSTHOG_HOST,
  );
}

export function scrubPostHogEvent(event: CaptureResult): CaptureResult {
  return {
    ...event,
    properties: sanitizePostHogProperties(event.properties) ?? {},
    ...(event.$set ? { $set: sanitizePostHogProperties(event.$set) } : {}),
    ...(event.$set_once
      ? { $set_once: sanitizePostHogProperties(event.$set_once) }
      : {}),
  };
}

export function initPostHogClient(): Promise<PostHog | null> {
  if (typeof window === "undefined") {
    return Promise.resolve(null);
  }

  const config = getClientPostHogConfig();
  if (!config) {
    if (process.env.NODE_ENV === "development" && !warnedMissing) {
      warnedMissing = true;
      const rawToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim();
      const rawHost = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim();
      const problem = !rawToken
        ? "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is missing"
        : !rawHost
          ? "NEXT_PUBLIC_POSTHOG_HOST is missing"
          : "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN or NEXT_PUBLIC_POSTHOG_HOST is invalid";
      console.warn(
        `PostHog disabled (${problem}); events will not be captured.`,
      );
    }
    return Promise.resolve(null);
  }

  if (!clientPromise) {
    clientPromise = import("posthog-js")
      .then(({ default: posthog }) => {
        if (!posthog.__loaded) {
          posthog.init(config.token, {
            api_host: config.host,
            defaults: "2026-08-30",
            capture_exceptions: true,
            disable_session_recording: true,
            enable_recording_console_log: false,
            capture_heatmaps: false,
            autocapture: false,
            person_profiles: "identified_only",
            persistence: "memory",
            reuseAnonymousId: true,
            before_send: scrubPostHogEvent,
            debug: process.env.NODE_ENV === "development",
          });
        }
        return posthog;
      })
      .catch(() => {
        clientPromise = null;
        return null;
      });
  }

  return clientPromise;
}

export async function capturePostHogEvent(
  eventName: string,
  properties?: Record<string, unknown>,
  options?: { sendInstantly?: boolean },
): Promise<void> {
  const client = await initPostHogClient();
  if (!client) return;
  client.capture(
    eventName,
    sanitizePostHogProperties(properties),
    options?.sendInstantly ? { send_instantly: true } : undefined,
  );
}

export async function identifyPostHogUser(
  userId: string,
  properties?: Record<string, unknown>,
): Promise<void> {
  const trimmedId = userId.trim();
  if (!trimmedId) return;
  const client = await initPostHogClient();
  if (!client) return;
  client.identify(trimmedId, sanitizePostHogProperties(properties));
}

export async function resetPostHogUser(): Promise<void> {
  if (!getClientPostHogConfig()) return;
  const client = await initPostHogClient();
  if (!client) return;
  client.reset();
}

export function markOAuthLoginPending(method: "google"): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      OAUTH_PENDING_KEY,
      JSON.stringify({ method, ts: Date.now() }),
    );
  } catch {}
}

export function clearOAuthLoginPending(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(OAUTH_PENDING_KEY);
  } catch {}
}

export function consumeOAuthLoginPending(): "google" | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(OAUTH_PENDING_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(OAUTH_PENDING_KEY);
    const parsed = JSON.parse(raw) as { method?: unknown; ts?: unknown };
    if (
      parsed.method === "google" &&
      typeof parsed.ts === "number" &&
      Date.now() - parsed.ts <= OAUTH_PENDING_TTL_MS
    ) {
      return "google";
    }
  } catch {}
  return null;
}
