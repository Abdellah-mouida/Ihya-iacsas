import { isIP } from "node:net";

export interface ClientIpOptions {
  /** Override trusted proxy detection (defaults to VERCEL=1 or TRUST_PROXY_HEADERS=true). */
  trustProxy?: boolean;
  /** Comma-separated or array of trusted reverse proxy IPs (defaults to TRUSTED_PROXY_IPS env). */
  trustedProxyIps?: string[];
  /** Direct TCP peer IP from socket/runtime when available. */
  directPeerIp?: string | null;
}

function normalizeIpCandidate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let value = raw.trim();
  if (!value || value.length > 64) return null;

  // Strip bracketed IPv6 port: [2001:db8::1]:1234 -> 2001:db8::1
  if (value.startsWith("[")) {
    const closeIdx = value.indexOf("]");
    if (closeIdx === -1) return null;
    value = value.slice(1, closeIdx);
  } else {
    // Strip IPv4 :port if present (exactly one colon and valid IPv4 before it)
    const firstColon = value.indexOf(":");
    const lastColon = value.lastIndexOf(":");
    if (firstColon > 0 && firstColon === lastColon) {
      const hostPart = value.slice(0, firstColon);
      const portPart = value.slice(firstColon + 1);
      if (/^\d{1,5}$/.test(portPart) && isIP(hostPart) === 4) {
        value = hostPart;
      }
    }
  }

  return isIP(value) !== 0 ? value : null;
}

function getConfiguredTrustedProxies(explicit?: string[]): Set<string> {
  if (explicit && explicit.length > 0) {
    return new Set(
      explicit
        .map((ip) => normalizeIpCandidate(ip))
        .filter((ip): ip is string => Boolean(ip)),
    );
  }
  const envList = process.env.TRUSTED_PROXY_IPS;
  if (!envList) return new Set();
  return new Set(
    envList
      .split(",")
      .map((ip) => normalizeIpCandidate(ip))
      .filter((ip): ip is string => Boolean(ip)),
  );
}

/**
 * Extracts the client IP address safely without trusting client-spoofable
 * forwarding headers unless running behind Vercel or an explicitly configured
 * trusted reverse proxy.
 */
export function extractClientIpFromHeaders(
  headerList: Headers,
  options?: ClientIpOptions,
): string {
  const peerIp = normalizeIpCandidate(options?.directPeerIp);
  const isVercel = process.env.VERCEL === "1";
  const trustProxy =
    options?.trustProxy ?? (isVercel || process.env.TRUST_PROXY_HEADERS === "true");

  if (!trustProxy) {
    return peerIp ?? "127.0.0.1";
  }

  const trustedProxies = getConfiguredTrustedProxies(options?.trustedProxyIps);
  if (trustedProxies.size > 0 && peerIp && !trustedProxies.has(peerIp)) {
    // Request did not arrive from a configured trusted proxy; ignore forwarding headers.
    return peerIp;
  }

  if (isVercel || options?.trustProxy) {
    const vercelForwarded = headerList.get("x-vercel-forwarded-for");
    if (vercelForwarded) {
      const parts = vercelForwarded
        .split(",")
        .map((p) => normalizeIpCandidate(p))
        .filter((ip): ip is string => Boolean(ip));
      if (parts.length > 0 && (isVercel || trustedProxies.size === 0)) {
        // On Vercel, x-vercel-forwarded-for is overwritten at the edge; first entry is client IP.
        if (isVercel) {
          return parts[0];
        }
      }
    }
  }

  if (isVercel) {
    const realIp = normalizeIpCandidate(headerList.get("x-real-ip"));
    if (realIp) return realIp;
  }

  // For reverse proxies: walk X-Forwarded-For from right to left, stripping known trusted proxies.
  const forwarded = headerList.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((part) => normalizeIpCandidate(part))
      .filter((ip): ip is string => Boolean(ip));
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      if (!trustedProxies.has(parts[i])) {
        return parts[i];
      }
    }
    if (parts.length > 0) {
      return parts[0];
    }
  }

  const realIpFallback = normalizeIpCandidate(headerList.get("x-real-ip"));
  if (realIpFallback) return realIpFallback;

  return peerIp ?? "127.0.0.1";
}

export function getClientIpFromRequest(request: Request): string {
  return extractClientIpFromHeaders(request.headers);
}
