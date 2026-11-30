import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { extractClientIpFromHeaders } from "../src/lib/request-ip";
import { signLocalRealtimeToken, verifyLocalRealtimeToken } from "../src/lib/chat/realtime/local-sse";

test.describe("Defense-in-depth hardening (IHY-SEC-014)", () => {
  test("extractClientIpFromHeaders ignores spoofable headers by default and resists spoofing behind trusted proxies", () => {
    const prevVercel = process.env.VERCEL;
    const prevTrust = process.env.TRUST_PROXY_HEADERS;
    const prevProxies = process.env.TRUSTED_PROXY_IPS;

    try {
      delete process.env.VERCEL;
      delete process.env.TRUST_PROXY_HEADERS;
      delete process.env.TRUSTED_PROXY_IPS;

      const spoofed = new Headers({
        "x-vercel-forwarded-for": "203.0.113.5, 10.0.0.1",
        "x-real-ip": "198.51.100.7",
        "x-forwarded-for": "9.9.9.9, 192.0.2.44",
      });
      // Without trusted proxy configuration, forwarding headers must not be trusted
      expect(extractClientIpFromHeaders(spoofed)).toBe("127.0.0.1");
      expect(
        extractClientIpFromHeaders(spoofed, { directPeerIp: "198.51.100.99" }),
      ).toBe("198.51.100.99");

      // On Vercel, x-vercel-forwarded-for is authoritative and validated
      process.env.VERCEL = "1";
      const h1 = new Headers({
        "x-vercel-forwarded-for": "203.0.113.5, 10.0.0.1",
        "x-forwarded-for": "1.2.3.4, 203.0.113.5",
      });
      expect(extractClientIpFromHeaders(h1)).toBe("203.0.113.5");

      const h2 = new Headers({
        "x-real-ip": "198.51.100.7",
        "x-forwarded-for": "1.2.3.4, 198.51.100.7",
      });
      expect(extractClientIpFromHeaders(h2)).toBe("198.51.100.7");

      // Behind configured trusted reverse proxy, strip known proxy hops from right
      delete process.env.VERCEL;
      process.env.TRUST_PROXY_HEADERS = "true";
      process.env.TRUSTED_PROXY_IPS = "10.0.0.2";
      const h3 = new Headers({
        "x-forwarded-for": "9.9.9.9, 192.0.2.44, 10.0.0.2",
      });
      expect(
        extractClientIpFromHeaders(h3, { directPeerIp: "10.0.0.2" }),
      ).toBe("192.0.2.44");

      // Untrusted peer attempting to spoof forwarding headers even when proxy trust is enabled
      expect(
        extractClientIpFromHeaders(h3, { directPeerIp: "198.51.100.55" }),
      ).toBe("198.51.100.55");

      // Malformed header strings fall back safely
      expect(
        extractClientIpFromHeaders(
          new Headers({ "x-forwarded-for": "evil;drop table, not-an-ip" }),
          { trustProxy: true },
        ),
      ).toBe("127.0.0.1");
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
      if (prevTrust === undefined) delete process.env.TRUST_PROXY_HEADERS;
      else process.env.TRUST_PROXY_HEADERS = prevTrust;
      if (prevProxies === undefined) delete process.env.TRUSTED_PROXY_IPS;
      else process.env.TRUSTED_PROXY_IPS = prevProxies;
    }
  });

  test("local realtime signing does not fall back to CHAT_ENCRYPTION_KEY", () => {
    const origAuth = process.env.AUTH_SECRET;
    const origNextAuth = process.env.NEXTAUTH_SECRET;
    const origApi = process.env.API_TOKEN_SECRET;
    const origChatKey = process.env.CHAT_ENCRYPTION_KEY;

    try {
      delete process.env.AUTH_SECRET;
      delete process.env.NEXTAUTH_SECRET;
      delete process.env.API_TOKEN_SECRET;
      process.env.CHAT_ENCRYPTION_KEY = "0".repeat(64);

      expect(() =>
        signLocalRealtimeToken({
          sub: "user-1",
          ch: ["user:user-1"],
          exp: Date.now() + 60_000,
          onl: true,
        }),
      ).toThrow();
      expect(verifyLocalRealtimeToken("abc.def")).toBeNull();
    } finally {
      if (origAuth !== undefined) process.env.AUTH_SECRET = origAuth;
      if (origNextAuth !== undefined) process.env.NEXTAUTH_SECRET = origNextAuth;
      if (origApi !== undefined) process.env.API_TOKEN_SECRET = origApi;
      if (origChatKey !== undefined) process.env.CHAT_ENCRYPTION_KEY = origChatKey;
      else delete process.env.CHAT_ENCRYPTION_KEY;
    }
  });

  test("moderation, user deletion, carousel, and admin error surfaces maintain defense-in-depth", () => {
    const moderationSource = readFileSync(
      path.join(process.cwd(), "src/lib/chat/moderation.ts"),
      "utf8",
    );
    expect(moderationSource).toContain("keyEpoch: true");
    expect(moderationSource).toContain("keyEpoch: message.keyEpoch");

    const deletionSource = readFileSync(
      path.join(process.cwd(), "src/lib/user-deletion.ts"),
      "utf8",
    );
    expect(deletionSource).toContain("keyEpoch: true");
    expect(deletionSource).toContain("keyEpoch: msg.keyEpoch");
    expect(deletionSource).toContain("keyEpoch: reencrypted.keyEpoch");

    const carouselSource = readFileSync(
      path.join(process.cwd(), "src/app/actions/carousel.ts"),
      "utf8",
    );
    expect(carouselSource).toMatch(/if\s*\(!onlyActive\)\s*\{\s*await requirePermission\("carousel:manage"\)/);

    const usersServiceSource = readFileSync(
      path.join(process.cwd(), "src/lib/services/users.ts"),
      "utf8",
    );
    expect(usersServiceSource).toContain("tempPasswordHash: null");
    expect(usersServiceSource).toContain("mustChangePassword: false");
    expect(usersServiceSource).toContain('WHERE role = \'ADMIN\' FOR UPDATE');
  });
});
