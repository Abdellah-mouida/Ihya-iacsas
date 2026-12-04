import { test, expect } from "@playwright/test";
import { NextRequest } from "next/server";
import { buildPageCspHeader } from "../src/middleware";

test.describe("HTTP security headers (IHY-SEC-010)", () => {
  test("buildPageCspHeader handles valid, missing, and malformed PostHog hosts safely", () => {
    const prevHost = process.env.NEXT_PUBLIC_POSTHOG_HOST;
    try {
      const req = new NextRequest("https://ihyaa.example/events");

      delete process.env.NEXT_PUBLIC_POSTHOG_HOST;
      const missingCsp = buildPageCspHeader(req, "test-nonce");
      expect(missingCsp).not.toContain("posthog");
      expect(missingCsp).not.toContain("worker-src");

      process.env.NEXT_PUBLIC_POSTHOG_HOST = "https://us.i.posthog.com/some/path/";
      const validCsp = buildPageCspHeader(req, "test-nonce");
      expect(validCsp).toMatch(
        /script-src 'self' 'nonce-test-nonce' 'strict-dynamic'(?: 'unsafe-eval')? https:\/\/us-assets\.i\.posthog\.com;/,
      );
      expect(validCsp).toContain(
        "connect-src 'self' https://*.ably.io wss://*.ably.io https://*.ably-realtime.com wss://*.ably-realtime.com https://res.cloudinary.com https://us.i.posthog.com https://us-assets.i.posthog.com",
      );
      expect(validCsp).not.toContain("/some/path");
      expect(validCsp).not.toContain("worker-src");

      for (const badHost of [
        "not-a-url",
        "javascript:alert(1)",
        "https://us.i.posthog.com; script-src 'unsafe-inline'",
        "http://us.i.posthog.com",
        "https://user:pass@us.i.posthog.com",
      ]) {
        process.env.NEXT_PUBLIC_POSTHOG_HOST = badHost;
        const malformedCsp = buildPageCspHeader(req, "test-nonce");
        expect(malformedCsp).not.toContain("posthog");
        expect(malformedCsp).not.toContain("unsafe-inline' ;");
        expect(malformedCsp).toContain(
          "script-src 'self' 'nonce-test-nonce' 'strict-dynamic'",
        );
      }
    } finally {
      if (prevHost === undefined) {
        delete process.env.NEXT_PUBLIC_POSTHOG_HOST;
      } else {
        process.env.NEXT_PUBLIC_POSTHOG_HOST = prevHost;
      }
    }
  });

  test("responses enforce strict nonce CSP without script-src unsafe-inline, expose HSTS/security headers, and load with zero CSP violations", async ({
    request,
    page,
  }) => {
    const [res1, res2] = await Promise.all([request.get("/"), request.get("/")]);
    expect(res1.status()).toBe(200);
    expect(res2.status()).toBe(200);
    const headers = res1.headers();

    expect(headers["x-powered-by"]).toBeUndefined();
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["strict-transport-security"]).toContain("max-age=31536000");

    const csp1 = headers["content-security-policy"];
    const csp2 = res2.headers()["content-security-policy"];
    expect(csp1).toContain("default-src 'self'");
    expect(csp1).toContain("frame-ancestors 'none'");
    expect(csp1).toContain("object-src 'none'");
    expect(csp1).toContain("'strict-dynamic'");
    expect(csp1).not.toMatch(/script-src[^;]*'unsafe-inline'/);

    const nonce1 = csp1.match(/'nonce-([^']+)'/)?.[1];
    const nonce2 = csp2.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce1).toBeTruthy();
    expect(nonce2).toBeTruthy();
    expect(nonce1).not.toBe(nonce2);

    await page.addInitScript(() => {
      (window as unknown as { __cspViolations?: string[] }).__cspViolations = [];
      document.addEventListener("securitypolicyviolation", (e) => {
        (window as unknown as { __cspViolations?: string[] }).__cspViolations?.push(
          `${e.violatedDirective}:${e.blockedURI}`,
        );
      });
    });

    for (const route of ["/", "/login", "/events"]) {
      await page.goto(route, { waitUntil: "load" });
    }

    const violations = await page.evaluate(
      () => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? [],
    );
    expect(violations).toEqual([]);
  });
});
