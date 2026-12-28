/**
 * Next.js Edge Middleware for Role-Based Access Control and Auth Routing
 * Enforces NextAuth role-based access on /admin, handles redirects for signed-in users on auth pages,
 * and redirects /admin/login to /login.
 */

import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { decideOnboardingRedirect } from "@/lib/onboarding-guard";
import { getPostHogCspSources } from "@/lib/posthog-config";
import { PUBLIC_LOCALIZABLE_PATTERN } from "@/lib/locale-links";
import {
  CANONICAL_SITE_URL,
  LEGACY_VERCEL_HOST,
} from "@/lib/seo-constants";

function stripLocalePrefix(pathname: string): {
  localePrefix: "en" | "ar" | null;
  basePath: string;
} {
  const normalized = pathname === "/" ? "/" : pathname.replace(/\/+$/, "") || "/";
  if (normalized === "/en" || normalized.startsWith("/en/")) {
    const rest = normalized === "/en" ? "/" : normalized.slice(3) || "/";
    if (PUBLIC_LOCALIZABLE_PATTERN.test(rest)) {
      return { localePrefix: "en", basePath: rest };
    }
  }
  if (normalized === "/ar" || normalized.startsWith("/ar/")) {
    const rest = normalized === "/ar" ? "/" : normalized.slice(3) || "/";
    if (PUBLIC_LOCALIZABLE_PATTERN.test(rest)) {
      return { localePrefix: "ar", basePath: rest };
    }
  }
  return { localePrefix: null, basePath: pathname };
}

async function getAuthToken(request: NextRequest) {
  const secret = process.env.AUTH_SECRET;
  // NextAuth v5/Auth.js uses __Secure-authjs.session-token over HTTPS or authjs.session-token over HTTP.
  // We attempt with secureCookie: true first if on HTTPS or if secure cookie header is present,
  // falling back to secureCookie: false (and vice versa).
  const isHttps =
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https:" ||
    request.cookies.has("__Secure-authjs.session-token") ||
    request.cookies.has("__Secure-next-auth.session-token");

  let token = await getToken({
    req: request,
    secret,
    secureCookie: isHttps,
  });

  if (!token && !isHttps) {
    // Attempt with secureCookie: true in case reverse proxy or test environment didn't set proto
    token = await getToken({
      req: request,
      secret,
      secureCookie: true,
    });
  } else if (!token && isHttps) {
    // Attempt with secureCookie: false in case of mixed dev environment
    token = await getToken({
      req: request,
      secret,
      secureCookie: false,
    });
  }

  return token;
}

const PUBLIC_AUTH_ROUTES = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
];

const PROTECTED_USER_ROUTES = [
  "/settings",
  "/profile",
  "/change-password",
  "/onboarding",
  "/chat",
  "/messages",
  "/notifications",
  "/u",
];

function isSafeRelativeUrl(url: string | null): boolean {
  if (!url) return false;
  // Must start with a single slash and not double slashes, backslash, or control chars
  if (
    !url.startsWith("/") ||
    url.startsWith("//") ||
    url.startsWith("/\\") ||
    /[\u0000-\u001f\u007f]/.test(url)
  ) {
    return false;
  }
  // Must not redirect to another auth route
  if (
    PUBLIC_AUTH_ROUTES.some((route) => url === route || url.startsWith(`${route}?`)) ||
    url === "/onboarding" ||
    url.startsWith("/onboarding?") ||
    url.startsWith("/onboarding/")
  ) {
    return false;
  }
  return true;
}

const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

const CSRF_PROTECTED_API_PREFIXES = [
  "/api/chat/",
  "/api/admin/",
  "/api/notifications",
  "/api/upload",
  "/api/user/",
  "/api/themes",
];

function isCrossOriginApiMutation(request: NextRequest): boolean {
  const { pathname } = request.nextUrl;
  if (
    !MUTATING_METHODS.has(request.method) ||
    !CSRF_PROTECTED_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  ) {
    return false;
  }

  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite === "cross-site") {
    return true;
  }

  const origin = request.headers.get("origin");
  if (!origin) return false;

  const expectedHost =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host") ||
    request.nextUrl.host;
  try {
    return new URL(origin).host !== expectedHost;
  } catch {
    return true;
  }
}

function generateCspNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function buildPageCspHeader(request: NextRequest, nonce: string): string {
  const isDev = process.env.NODE_ENV !== "production";
  const isHttps =
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https:" ||
    process.env.VERCEL === "1";
  const { scriptSources, connectSources } = getPostHogCspSources(
    process.env.NEXT_PUBLIC_POSTHOG_HOST,
  );
  const posthogScriptSource =
    scriptSources.length > 0 ? ` ${scriptSources.join(" ")}` : "";
  const posthogConnectSource =
    connectSources.length > 0 ? ` ${connectSources.join(" ")}` : "";

  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}${posthogScriptSource}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://res.cloudinary.com https://api.cloudinary.com https://images.unsplash.com https://*.googleusercontent.com",
    "font-src 'self' data:",
    `connect-src 'self' https://*.ably.io wss://*.ably.io https://*.ably-realtime.com wss://*.ably-realtime.com https://res.cloudinary.com${posthogConnectSource}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://accounts.google.com",
    ...(isHttps ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow Next.js metadata / AI discovery endpoints cleanly through middleware
  if (pathname === "/llms.txt" || pathname === "/llms-full.txt") {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/v1") || pathname.startsWith("/.well-known/")) {
    return NextResponse.next();
  }

  const isApiRoute = pathname.startsWith("/api/");

  // Consolidate legacy default vercel.app host -> canonical production domain in production only.
  const requestHost =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host") ||
    request.nextUrl.host;
  if (
    !isApiRoute &&
    process.env.VERCEL_ENV === "production" &&
    requestHost === LEGACY_VERCEL_HOST
  ) {
    const targetUrl = new URL(
      `${pathname}${request.nextUrl.search}`,
      CANONICAL_SITE_URL,
    );
    return NextResponse.redirect(targetUrl, 308);
  }

  // Serve IndexNow verification key file when INDEXNOW_API_KEY is configured.
  const indexNowKey = process.env.INDEXNOW_API_KEY?.trim();
  if (
    indexNowKey &&
    /^[a-zA-Z0-9-]{8,128}$/.test(indexNowKey) &&
    pathname === `/${indexNowKey}.txt`
  ) {
    return new NextResponse(indexNowKey, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
      },
    });
  }

  if (isCrossOriginApiMutation(request)) {
    return NextResponse.json(
      { error: "Cross-origin request rejected" },
      { status: 403 },
    );
  }

  const { localePrefix, basePath: effectivePathname } = stripLocalePrefix(pathname);
  const nonce = isApiRoute ? "" : generateCspNonce();
  const cspHeader = isApiRoute ? "" : buildPageCspHeader(request, nonce);
  const isPreview = process.env.VERCEL_ENV === "preview";

  const nextWithPageCsp = () => {
    if (isApiRoute) return NextResponse.next();
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-nonce", nonce);
    requestHeaders.set("Content-Security-Policy", cspHeader);
    if (localePrefix) {
      requestHeaders.set("x-ihyaa-locale", localePrefix);
    }
    let response: NextResponse;
    if (localePrefix === "en") {
      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = effectivePathname;
      response = NextResponse.rewrite(rewriteUrl, {
        request: {
          headers: requestHeaders,
        },
      });
    } else {
      response = NextResponse.next({
        request: {
          headers: requestHeaders,
        },
      });
    }
    response.headers.set("Content-Security-Policy", cspHeader);
    if (isPreview) {
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
    }
    return response;
  };

  const redirectWithCsp = (url: URL | string, status?: number) => {
    const response = status
      ? NextResponse.redirect(url, status)
      : NextResponse.redirect(url);
    if (cspHeader) {
      response.headers.set("Content-Security-Policy", cspHeader);
    }
    return response;
  };

  // Canonicalize /ar and /ar/* public routes -> unprefixed Arabic default URLs.
  if (localePrefix === "ar") {
    const canonicalUrl = request.nextUrl.clone();
    canonicalUrl.pathname = effectivePathname;
    return redirectWithCsp(canonicalUrl, 308);
  }

  // Legacy /account redirect -> /profile
  if (pathname === "/account" || pathname.startsWith("/account/")) {
    const profileUrl = new URL(
      pathname.replace(/^\/account/, "/profile"),
      request.url,
    );
    profileUrl.search = request.nextUrl.search;
    return redirectWithCsp(profileUrl, 308);
  }

  // Legacy admin login URL redirect -> /login
  if (pathname === "/admin/login") {
    const rawNext =
      request.nextUrl.searchParams.get("next") ||
      request.nextUrl.searchParams.get("callbackUrl");
    const safeNext = isSafeRelativeUrl(rawNext) ? rawNext! : "/admin";
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", safeNext);
    return redirectWithCsp(loginUrl);
  }

  const token = await getAuthToken(request);

  if (token?.mustChangePassword === true) {
    if (isApiRoute) {
      if (!pathname.startsWith("/api/auth")) {
        return NextResponse.json(
          { error: "Password change required", code: "PASSWORD_CHANGE_REQUIRED" },
          { status: 403 },
        );
      }
      return NextResponse.next();
    }

    const isChangePasswordAllowedPage =
      effectivePathname === "/change-password" ||
      effectivePathname.startsWith("/change-password/") ||
      effectivePathname === "/403" ||
      effectivePathname === "/terms" ||
      effectivePathname === "/privacy" ||
      effectivePathname === "/signout" ||
      effectivePathname === "/sign-out";

    if (!isChangePasswordAllowedPage) {
      return redirectWithCsp(new URL("/change-password", request.url));
    }
    return nextWithPageCsp();
  }

  const onboardingRedirect = decideOnboardingRedirect({
    pathname: effectivePathname,
    search: request.nextUrl.search,
    authenticated: Boolean(token),
    onboardingComplete: token?.onboardingComplete === true,
  });
  if (onboardingRedirect) {
    return redirectWithCsp(new URL(onboardingRedirect, request.url));
  }

  // 1. Check if user is already signed in on public auth routes
  const isPublicAuthRoute = PUBLIC_AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );

  if (isPublicAuthRoute) {
    if (token) {
      const callbackUrl = request.nextUrl.searchParams.get("callbackUrl");
      const target = isSafeRelativeUrl(callbackUrl) ? callbackUrl! : "/";
      return redirectWithCsp(new URL(target, request.url));
    }
    return nextWithPageCsp();
  }

  // 2. Protected user routes (/settings, /profile, /change-password, /onboarding)
  const isProtectedUserRoute = PROTECTED_USER_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );

  if (isProtectedUserRoute) {
    if (!token) {
      const loginUrl = new URL("/login", request.url);
      const callbackUrl = pathname + (request.nextUrl.search || "");
      loginUrl.searchParams.set("callbackUrl", callbackUrl);
      return redirectWithCsp(loginUrl);
    }
    return nextWithPageCsp();
  }

  // 3. Protected /admin routes
  if (pathname.startsWith("/admin")) {
    if (!token) {
      const loginUrl = new URL("/login", request.url);
      const callbackUrl = pathname + (request.nextUrl.search || "");
      loginUrl.searchParams.set("callbackUrl", callbackUrl);
      return redirectWithCsp(loginUrl);
    }

    const role = token.role as string | undefined;

    // Regular users or unauthenticated roles cannot access admin -> real 403
    if (role !== "ADMIN" && role !== "MODERATOR") {
      return redirectWithCsp(new URL("/403", request.url));
    }

    // MODERATOR role has restricted access:
    // Disallowed: /admin/users, /admin/audit, /admin/settings
    if (role === "MODERATOR") {
      const restrictedForModerator = [
        "/admin/users",
        "/admin/audit",
        "/admin/logs",
        "/admin/settings",
      ];
      const isRestricted = restrictedForModerator.some(
        (r) => pathname === r || pathname.startsWith(r + "/"),
      );
      if (isRestricted) {
        return redirectWithCsp(new URL("/403", request.url));
      }
    }

    return nextWithPageCsp();
  }

  return nextWithPageCsp();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, icon.png, apple-icon.png, manifest.webmanifest, sitemap.xml, robots.txt
     * - public static images / media files
     */
    "/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|manifest.webmanifest|sitemap.xml|robots.txt|opengraph-image|twitter-image|images|icons|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|webmanifest)$).*)",
  ],
};
