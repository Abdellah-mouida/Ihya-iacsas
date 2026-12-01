"use client";

import { notify } from "@/lib/toast";

const NETWORK_TOAST_ID = "ihyaa-network-status";

let offlineActive = false;
let offlineToastShown = false;
let lastOfflineToastAt = 0;
let listenersInstalled = false;
let customMessages: { noInternet: string; backOnline: string } | null = null;

export function setNetworkMessages(messages: {
  noInternet: string;
  backOnline: string;
}): void {
  customMessages = messages;
}

function getNetworkMessages(): { noInternet: string; backOnline: string } {
  if (customMessages) return customMessages;
  const isAr =
    typeof document !== "undefined" &&
    document.documentElement.lang.toLowerCase().startsWith("ar");
  return isAr
    ? {
        noInternet: "لا يوجد اتصال بالإنترنت",
        backOnline: "عاد الاتصال بالإنترنت",
      }
    : {
        noInternet: "No internet connection",
        backOnline: "Back online",
      };
}

export function isCurrentlyOffline(): boolean {
  return (
    offlineActive ||
    (typeof navigator !== "undefined" && navigator.onLine === false)
  );
}

export function isNetworkError(err: unknown): boolean {
  if (
    err &&
    typeof err === "object" &&
    "name" in err &&
    (err as { name?: unknown }).name === "AbortError"
  ) {
    return false;
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  if (err instanceof TypeError) {
    return true;
  }
  if (err instanceof Error) {
    return /failed to fetch|networkerror|network request failed|load failed|err_internet_disconnected|err_network|fetch failed/i.test(
      err.message,
    );
  }
  return false;
}

export function reportOffline(options?: { silent?: boolean; refresh?: boolean }): void {
  offlineActive = true;
  if (options?.silent) {
    return;
  }
  const now = Date.now();
  if (offlineToastShown && !(options?.refresh && now - lastOfflineToastAt > 4500)) {
    return;
  }
  offlineToastShown = true;
  lastOfflineToastAt = now;
  notify.error(getNetworkMessages().noInternet, {
    id: NETWORK_TOAST_ID,
    duration: 4500,
  });
}

export function reportOnline(): void {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return;
  }
  if (!offlineActive) return;
  offlineActive = false;
  const shouldToast = offlineToastShown;
  offlineToastShown = false;
  if (shouldToast) {
    notify.success(getNetworkMessages().backOnline, {
      id: NETWORK_TOAST_ID,
      duration: 2500,
    });
  }
}

/**
 * Call inside form/action catch blocks. If the error is a connection outage,
 * ensures the single deduplicated "No internet connection" toast is shown
 * and returns the localized message so callers avoid generic fallback errors.
 */
export function getNetworkErrorMessage(err: unknown): string | null {
  if (!isNetworkError(err) && !isCurrentlyOffline()) {
    return null;
  }
  reportOffline({ refresh: true });
  return getNetworkMessages().noInternet;
}

function getHeaderValue(
  headers: HeadersInit | undefined,
  name: string,
): string | null {
  if (!headers) return null;
  if (headers instanceof Headers) {
    return headers.get(name);
  }
  const target = name.toLowerCase();
  if (Array.isArray(headers)) {
    for (const [k, v] of headers) {
      if (k.toLowerCase() === target) return v;
    }
    return null;
  }
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return v ?? null;
  }
  return null;
}

function isPrefetchFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): boolean {
  const initNext = getHeaderValue(init?.headers, "next-router-prefetch");
  const initPurpose = getHeaderValue(init?.headers, "purpose");
  if (initNext === "1" || initPurpose === "prefetch") return true;

  if (typeof Request !== "undefined" && input instanceof Request) {
    const reqNext = input.headers.get("next-router-prefetch");
    const reqPurpose = input.headers.get("purpose");
    if (reqNext === "1" || reqPurpose === "prefetch") return true;
  }

  return false;
}

export function installGlobalNetworkListeners(): () => void {
  if (typeof window === "undefined" || listenersInstalled) {
    return () => {};
  }
  listenersInstalled = true;

  const onOffline = () => reportOffline();
  const onOnline = () => reportOnline();

  window.addEventListener("offline", onOffline);
  window.addEventListener("online", onOnline);

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    reportOffline();
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const prefetch = isPrefetchFetch(input, init);
    try {
      const response = await origFetch(input, init);
      if (offlineActive && (typeof navigator === "undefined" || navigator.onLine)) {
        reportOnline();
      }
      return response;
    } catch (err) {
      if (prefetch) {
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          reportOffline({ silent: true });
        }
      } else if (isNetworkError(err)) {
        reportOffline();
      }
      throw err;
    }
  };

  return () => {
    window.removeEventListener("offline", onOffline);
    window.removeEventListener("online", onOnline);
    window.fetch = origFetch;
    listenersInstalled = false;
  };
}
