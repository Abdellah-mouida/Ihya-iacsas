export interface PostHogConfig {
  token: string;
  host: string;
  assetOrigin: string | null;
}

export interface PostHogCspSources {
  valid: boolean;
  ingestOrigin: string | null;
  assetOrigin: string | null;
  scriptSources: string[];
  connectSources: string[];
}

const SENSITIVE_PROPERTY_KEYS = new Set([
  "email",
  "name",
  "fullName",
  "full_name",
  "firstName",
  "first_name",
  "lastName",
  "last_name",
  "phone",
  "password",
  "accessToken",
  "access_token",
  "refreshToken",
  "refresh_token",
  "secret",
  "message",
  "body",
  "content",
  "motive",
  "$ip",
]);

const URL_PROPERTY_KEYS = new Set([
  "$current_url",
  "$referrer",
  "$initial_referrer",
  "$referring_domain",
  "$prev_pageview_pathname",
]);

export function parsePostHogHost(rawHost: string | undefined): {
  origin: string;
  assetOrigin: string | null;
} | null {
  const trimmed = rawHost?.trim();
  if (!trimmed || /[\s;,'"]/.test(trimmed)) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.username || parsed.password) {
    return null;
  }

  const isLocalHttp =
    parsed.protocol === "http:" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");

  if (parsed.protocol !== "https:" && !isLocalHttp) {
    return null;
  }

  const assetOrigin = parsed.hostname.endsWith(".i.posthog.com")
    ? `${parsed.protocol}//${parsed.hostname.replace(
        /\.i\.posthog\.com$/,
        "-assets.i.posthog.com",
      )}${parsed.port ? `:${parsed.port}` : ""}`
    : null;

  return {
    origin: parsed.origin,
    assetOrigin,
  };
}

export function parsePostHogConfig(
  rawToken: string | undefined,
  rawHost: string | undefined,
): PostHogConfig | null {
  const token = rawToken?.trim();
  if (!token || /[\s;,'"]/.test(token)) {
    return null;
  }

  const parsedHost = parsePostHogHost(rawHost);
  if (!parsedHost) {
    return null;
  }

  return {
    token,
    host: parsedHost.origin,
    assetOrigin: parsedHost.assetOrigin,
  };
}

export function getPostHogCspSources(
  rawHost: string | undefined,
): PostHogCspSources {
  const parsed = parsePostHogHost(rawHost);
  if (!parsed) {
    return {
      valid: false,
      ingestOrigin: null,
      assetOrigin: null,
      scriptSources: [],
      connectSources: [],
    };
  }

  const scriptSources = parsed.assetOrigin ? [parsed.assetOrigin] : [];
  const connectSources = parsed.assetOrigin
    ? [parsed.origin, parsed.assetOrigin]
    : [parsed.origin];

  return {
    valid: true,
    ingestOrigin: parsed.origin,
    assetOrigin: parsed.assetOrigin,
    scriptSources,
    connectSources,
  };
}

function stripUrlQueryAndHash(value: string): string {
  try {
    const u = new URL(value);
    return `${u.origin}${u.pathname}`;
  } catch {
    return value.split(/[?#]/)[0] ?? value;
  }
}

export function sanitizePostHogProperties<
  T extends Record<string, unknown> | undefined,
>(props: T): T {
  if (!props || typeof props !== "object") {
    return props;
  }

  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (SENSITIVE_PROPERTY_KEYS.has(key)) {
      continue;
    }
    if (URL_PROPERTY_KEYS.has(key) && typeof value === "string") {
      cleaned[key] = stripUrlQueryAndHash(value);
      continue;
    }
    cleaned[key] = value;
  }

  return cleaned as T;
}
