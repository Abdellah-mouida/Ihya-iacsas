/**
 * Next.js Edge Middleware for Role-Based Access Control and Auth Routing
 * Enforces NextAuth role-based access on /admin, handles redirects for signed-in users on auth pages,
 * and redirects /admin/login to /login.
 */

import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { decideOnboardingRedirect } from "@/lib/onboarding-guard";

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

function buildPageCspHeader(nonce: string): string {
  const isDev = process.env.NODE_ENV !== "production";
  const isVercelProd = process.env.VERCEL === "1";

  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    ...(isDev ? ["'unsafe-eval'"] : []),
    "https://accounts.google.com",
    "https://*.vercel-scripts.com",
    "https://va.vercel-scripts.com",
  ].join(" ");

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://res.cloudinary.com https://lh3.googleusercontent.com https://*.googleusercontent.com",
    "media-src 'self' blob: https://res.cloudinary.com",
    "connect-src 'self' https://api.cloudinary.com https://res.cloudinary.com https://*.ably.io https://*.ably-realtime.com wss://*.ably.io wss://*.ably-realtime.com https://accounts.google.com https://vitals.vercel-insights.com",
    "frame-src 'self' https://accounts.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://accounts.google.com",
    "frame-ancestors 'none'",
    ...(isVercelProd ? ["upgrade-insecure-requests"] : []),
  ];

  return directives.join("; ");
}

function nextWithPageCsp(request: NextRequest, nonce: string): NextResponse {
  const requestHeaders = new Headers(request.headers);
  const csp = buildPageCspHeader(nonce);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

const PASSWORD_CHANGE_ALLOWED_PAGES = [
  "/change-password",
  "/403",
  "/terms",
  "/privacy",
  "/signout",
  "/sign-out",
];

function isPasswordChangeAllowedPage(pathname: string): boolean {
  return PASSWORD_CHANGE_ALLOWED_PAGES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/v1")) {
    return NextResponse.next();
  }

  if (isCrossOriginApiMutation(request)) {
    return NextResponse.json(
      { error: "Cross-origin request rejected" },
      { status: 403 },
    );
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");

  // Legacy /account redirect -> /profile
  if (pathname === "/account" || pathname.startsWith("/account/")) {
    const profileUrl = new URL(
      pathname.replace(/^\/account/, "/profile"),
      request.url,
    );
    profileUrl.search = request.nextUrl.search;
    return NextResponse.redirect(profileUrl, 308);
  }

  // Legacy admin login URL redirect -> /login
  if (pathname === "/admin/login") {
    const rawNext =
      request.nextUrl.searchParams.get("next") ||
      request.nextUrl.searchParams.get("callbackUrl");
    const safeNext = isSafeRelativeUrl(rawNext) ? rawNext! : "/admin";
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", safeNext);
    return NextResponse.redirect(loginUrl);
  }

  const token = await getAuthToken(request);

  if (token?.mustChangePassword === true) {
    if (pathname.startsWith("/api/") && !pathname.startsWith("/api/auth")) {
      return NextResponse.json(
        {
          error: "Password change required before accessing this resource",
          code: "PASSWORD_CHANGE_REQUIRED",
        },
        { status: 403 },
      );
    }

    if (!pathname.startsWith("/api/") && !isPasswordChangeAllowedPage(pathname)) {
      return NextResponse.redirect(new URL("/change-password", request.url));
    }
  }

  const onboardingRedirect = decideOnboardingRedirect({
    pathname,
    search: request.nextUrl.search,
    authenticated: Boolean(token),
    onboardingComplete: token?.onboardingComplete === true,
  });
  if (onboardingRedirect) {
    return NextResponse.redirect(new URL(onboardingRedirect, request.url));
  }

  // 1. Check if user is already signed in on public auth routes
  const isPublicAuthRoute = PUBLIC_AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );

  if (isPublicAuthRoute) {
    if (token) {
      const callbackUrl = request.nextUrl.searchParams.get("callbackUrl");
      const target = isSafeRelativeUrl(callbackUrl) ? callbackUrl! : "/";
      return NextResponse.redirect(new URL(target, request.url));
    }
    return nextWithPageCsp(request, nonce);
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
      return NextResponse.redirect(loginUrl);
    }
    return nextWithPageCsp(request, nonce);
  }

  // 3. Protected /admin routes
  if (pathname.startsWith("/admin")) {
    if (!token) {
      const loginUrl = new URL("/login", request.url);
      const callbackUrl = pathname + (request.nextUrl.search || "");
      loginUrl.searchParams.set("callbackUrl", callbackUrl);
      return NextResponse.redirect(loginUrl);
    }

    const role = token.role as string | undefined;

    // Regular users or unauthenticated roles cannot access admin -> real 403
    if (role !== "ADMIN" && role !== "MODERATOR") {
      return NextResponse.redirect(new URL("/403", request.url));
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
        return NextResponse.redirect(new URL("/403", request.url));
      }
    }

    return nextWithPageCsp(request, nonce);
  }

  return nextWithPageCsp(request, nonce);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, icon.png, apple-icon.png
     * - public static images / media files
     */
    "/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|images|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)",
  ],
};
