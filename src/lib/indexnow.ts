import { getLocalizedPath, getSiteUrl, normalizeBasePath } from "@/lib/seo";

const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

const BLOCKED_INDEXNOW_PREFIXES = [
  "/admin",
  "/api",
  "/search",
  "/chat",
  "/messages",
  "/profile",
  "/settings",
  "/onboarding",
  "/notifications",
  "/book",
  "/u",
  "/login",
  "/signup",
  "/forgot-password",
  "/verify-email",
  "/change-password",
  "/403",
];

const PUBLIC_EXACT_PATHS = new Set([
  "/",
  "/about",
  "/activities",
  "/events",
  "/gallery",
  "/branches",
  "/contact",
  "/terms",
  "/privacy",
]);

export function getIndexNowKey(): string | null {
  const raw = process.env.INDEXNOW_API_KEY?.trim();
  if (!raw || !/^[a-zA-Z0-9-]{8,128}$/.test(raw)) {
    return null;
  }
  return raw;
}

export function isAllowlistedPublicPath(rawPath: string): boolean {
  const normalized = normalizeBasePath(rawPath);
  if (
    BLOCKED_INDEXNOW_PREFIXES.some(
      (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
    ) ||
    normalized.endsWith("/book")
  ) {
    return false;
  }
  if (PUBLIC_EXACT_PATHS.has(normalized)) return true;
  if (/^\/gallery\/albums\/[^/?#]+$/.test(normalized)) return true;
  if (/^\/activities\/[^/?#]+$/.test(normalized)) return true;
  if (/^\/events\/[^/?#]+$/.test(normalized)) return true;
  if (/^\/branches\/[^/?#]+$/.test(normalized)) return true;
  if (/^\/branches\/[^/?#]+\/gallery$/.test(normalized)) return true;
  return false;
}

export function filterIndexNowUrls(paths: string[], siteUrl = getSiteUrl()): string[] {
  let hostUrl: URL;
  try {
    hostUrl = new URL(siteUrl);
  } catch {
    return [];
  }
  if (
    hostUrl.protocol !== "https:" ||
    hostUrl.hostname === "localhost" ||
    hostUrl.hostname === "127.0.0.1" ||
    hostUrl.hostname.endsWith(".vercel.app")
  ) {
    return [];
  }

  const out = new Set<string>();
  for (const path of paths) {
    if (!isAllowlistedPublicPath(path)) continue;
    const arPath = getLocalizedPath(path, "ar");
    const enPath = getLocalizedPath(path, "en");
    out.add(`${hostUrl.origin}${arPath === "/" ? "" : arPath}` || hostUrl.origin);
    out.add(`${hostUrl.origin}${enPath}`);
  }
  return Array.from(out);
}

export async function submitPublicUrlsToIndexNow(
  paths: string[],
): Promise<{ submitted: boolean; urlCount: number }> {
  const key = getIndexNowKey();
  if (!key) return { submitted: false, urlCount: 0 };

  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
    return { submitted: false, urlCount: 0 };
  }

  const siteUrl = getSiteUrl();
  const urlList = filterIndexNowUrls(paths, siteUrl);
  if (urlList.length === 0) return { submitted: false, urlCount: 0 };

  const host = new URL(siteUrl).host;
  try {
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host,
        key,
        keyLocation: `${siteUrl}/${key}.txt`,
        urlList,
      }),
      signal: AbortSignal.timeout(3000),
    });
    return { submitted: res.ok, urlCount: urlList.length };
  } catch {
    return { submitted: false, urlCount: 0 };
  }
}
