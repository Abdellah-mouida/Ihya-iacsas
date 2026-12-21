# Ihyaa Youth Program — Initial Technical & International SEO Audit

**Date:** 2026-12-05  
**Branch:** `dev` (based on `46888d8`)  
**Audited Production Deployment:** `https://ihyaa.is-cool.dev` (Vercel project `ihya-iacsas`, team `abdellah-projects`)  
**Confirmed Canonical Production Origin:** `https://ihyaa.is-cool.dev`

---

## 1. Executive Summary

Ihyaa (`برنامج إحياء الشبابي` / `Ihyaa Youth Program`) already has a solid baseline in `src/lib/seo.ts`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/components/seo/json-ld.tsx`, and `noindex` headers on authenticated/admin/auth routes. However, deep codebase and live-deployment inspection uncovered **eight structural gaps** limiting international discoverability, crawlability, and canonical consolidation:

1. **Canonical Domain Split & Fallback Mismatch:** Both `https://ihyaa.is-cool.dev` and `https://ihya-iacsas.vercel.app` currently serve HTTP `200 OK` on Vercel (`redirect: null` on both). `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_APP_URL` are unset in Vercel env vars, and `src/lib/seo.ts` falls back to `https://ihya-iacsas.vercel.app` while `src/lib/email.ts` falls back to `https://ihyaa.is-cool.dev`.
2. **No Crawlable English URLs or `hreflang` Links:** Arabic and English share the exact same URLs (`/`, `/events`, `/gallery`, `/gallery/albums/[slug]`, `/terms`, `/privacy`) via cookie (`ihyaa-locale`) + `localStorage`. Search bots (without cookies) only ever crawl Arabic, `alternates.languages` (`hreflang`) is completely missing from `<head>`, and `sitemap.xml` emits no `<xhtml:link rel="alternate">` links.
3. **Client-Only Events Rendering on `/events`:** `src/app/events/page.tsx` fetches events for JSON-LD only and renders `<EventsClientView />` with no initial server data. `EventsHeader`, `OpenEvents`, and `PastEvents` fetch via Server Action on mount (`useEffect` / `useLive`), leaving initial SSR HTML without event cards for crawlers and slowing LCP.
4. **Locale Metadata & OG Image Consistency:** `seo.homeTitle` mixes both languages (`برنامج إحياء الشبابي — Ihyaa Youth Program`). `src/app/opengraph-image.tsx` and `src/app/events/opengraph-image.tsx` are English-only, and `src/app/gallery/albums/[slug]/opengraph-image.tsx` discards Arabic album titles (`Photo Album` fallback when Arabic Unicode is detected because `next/og` default sans font lacks Arabic shaping without explicit font loading).
5. **Structured Data Completeness:**
   - Homepage has `Organization`, `WebSite`, and `BreadcrumbList`, but lacks `WebPage` (`inLanguage`, `isPartOf`), `areaServed` / active branch cities, and `ContactPoint` / social links consistency.
   - `/events` outputs `Event` items without `@id`, `organizer.@id`, or `WebPage` / `CollectionPage` wrapper.
   - `/gallery` and `/gallery/albums/[slug]` lack `WebPage`/`CollectionPage` linkage and album `inLanguage`.
   - `/terms` and `/privacy` emit `WebPage` without `isPartOf` (`#website`).
6. **Album Metadata Description Truncation Bug:** `src/app/gallery/albums/[slug]/page.tsx` ignores `rawDesc` whenever its length is `< 120` or `> 160` characters instead of trimming/normalizing valid shorter descriptions.
7. **Missing Search Engine Verification & IndexNow Support:** No env-driven verification tags (`google-site-verification`, `msvalidate.01`, `yandex-verification`) in `generateMetadata`, and no IndexNow key route or safe public-URL submission helper.
8. **Static Caching vs Cookie Reading:** Reading `cookies()` in `getRequestLocale()` causes `/` (`export const revalidate = 300`) to emit `Cache-Control: private, no-cache, no-store` at runtime (`age: 0`). Supporting clean `/en/...` URL routing decouples bot/clean-URL locale resolution from cookie dependency where URL prefix dictates locale.

---

## 2. Current Stack & Routing Architecture

| Area | Current Implementation | Audit Finding |
| :--- | :--- | :--- |
| Framework | Next.js `16.4.6` (App Router, Turbopack) | Uses `src/middleware.ts` (note Next 16 deprecation warning for `proxy.ts`; preserve compatibility). |
| Hosting & CDN | Vercel (`ihya-iacsas`, `abdellah-projects`) | Two production domains attached (`ihyaa.is-cool.dev`, `ihya-iacsas.vercel.app`) with no redirect between them. |
| Default Locale | Arabic (`ar`, `dir="rtl"`) | Stored in `ihyaa-locale` cookie and `localStorage`; `LocaleProvider` wraps `<Direction.DirectionProvider>`. |
| Secondary Locale | English (`en`, `dir="ltr"`) | Client toggle via `LanguageSwitcher` (`data-testid="language-switcher-btn"`). No `/en/...` URL existed prior to this work. |
| Fonts | `Noto_Kufi_Arabic` (`preload: true`, `swap`), `Montserrat` (`preload: false`, `swap`) | Good Arabic-first font priority; keep `display: "swap"`. |
| Images | `SmoothImage` + `next/image`, `images.formats: ["image/avif", "image/webp"]`, pre-encoded hero AVIF (`group-portrait-hero-*.avif`) | Good LCP hero optimization; verify alt text across all public components. |
| Security Headers | Nonce CSP in `src/middleware.ts`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, HSTS in prod | `X-DNS-Prefetch-Control: off` is set in `next.config.ts` while `layout.tsx` uses `<link rel="preconnect" href="https://res.cloudinary.com">`. Meta verification tags are CSP-safe (`<meta>` does not require inline scripts). |

---

## 3. Complete Route Classification (Privacy & Indexability)

| Route Pattern | Classification | Robots / Indexing Policy | Sitemap | Server Auth Enforcement |
| :--- | :--- | :--- | :--- | :--- |
| `/`, `/en` | **Public & Indexable** | `index: true, follow: true` | Included (with `ar`/`en`/`x-default`) | None |
| `/about`, `/en/about` | **Public & Indexable** | `index: true, follow: true` | Included | None |
| `/activities`, `/activities/[slug]`, `/en/activities*` | **Public & Indexable** | `index: true, follow: true` | Included | None |
| `/events`, `/events/[slug]`, `/en/events*` | **Public & Indexable** | `index: true, follow: true` | Included | None |
| `/gallery`, `/en/gallery` | **Public & Indexable** | `index: true, follow: true` | Included | None (draft albums filtered to admins only) |
| `/gallery/albums/[slug]`, `/en/gallery/albums/[slug]` | **Public & Indexable (when `published=true`)** | `index: true, follow: true` if published; `404` for anonymous on draft; `noindex, nofollow` for admin draft preview | Published only | Draft gating in `getAlbumBySlug` |
| `/branches`, `/branches/[slug]`, `/en/branches*` | **Public & Indexable (when `active=true`)** | `index: true, follow: true` if active; `404` for inactive/unknown | Active branches included | Active gating in `getPublicBranchBySlug` |
| `/contact`, `/en/contact` | **Public & Indexable** | `index: true, follow: true` | Included | None |
| `/terms`, `/en/terms` | **Public & Indexable** | `index: true, follow: true` | Included | None |
| `/privacy`, `/en/privacy` | **Public & Indexable** | `index: true, follow: true` | Included | None |
| `/search`, `/en/search` | **Public, Non-Indexable** | `index: false, follow: true` | Excluded, disallowed in `robots.txt` | Public data only (rate-limited APIs) |
| `/login`, `/signup` | **Public, Non-Indexable** | `index: false, follow: true` | Excluded | Redirects signed-in users away |
| `/forgot-password`, `/verify-email`, `/change-password` | **Public/Auth-Flow, Non-Indexable** | `index: false, follow: false` | Excluded, disallowed in `robots.txt` | Session/token guarded |
| `/book`, `/events/[slug]/book`, `/events/majlis-ihyaa/book` | **Authenticated Flow, Non-Indexable** | `index: false, follow: false` | Excluded, disallowed in `robots.txt` | Redirects to `/login` + onboarding guard |
| `/profile`, `/settings`, `/onboarding`, `/notifications` | **Authenticated User, Non-Indexable** | `index: false, follow: false` | Excluded, disallowed in `robots.txt` | Middleware + page `auth()` guard |
| `/chat`, `/chat/invite/[token]`, `/messages`, `/u/[id]` | **Private / Social / User-Specific** | `index: false, follow: false` | Excluded, disallowed in `robots.txt` | Middleware + chat terms + ban/role guards |
| `/admin`, `/admin/*` | **Administrative** | `index: false, follow: false` | Excluded, disallowed in `robots.txt` | Middleware + `ADMIN`/`MODERATOR` RBAC |
| `/403`, `not-found.tsx`, `forbidden.tsx` | **Error Pages** | Real `403`/`404` HTTP status, `noindex, nofollow` | Excluded | N/A |
| `/api/*`, `/api/v1/*`, `/.well-known/*` | **API & App Links** | `X-Robots-Tag: noindex` (via non-HTML/API policy), disallowed `/api` in `robots.txt` | Excluded | JWT / Session / CSRF / Rate-limit |

---

## 4. Core Web Vitals, Accessibility & Bundle Notes

- **LCP:** Hero uses `priority` + `fetchPriority="high"` + responsive pre-encoded `.avif` loader (`384` to `2048` px). Keeping initial SSR event data on `/events` removes an extra client round-trip waterfall (`useEffect` -> Server Action) before rendering event cards.
- **CLS:** Hero uses explicit `min-h` and `aspect-[1.351/1]`; `MapSkeleton` and `GallerySkeleton` reserve aspect-ratio boxes; `Noto_Kufi_Arabic` uses `display: "swap"` and `preload: true`.
- **INP / JS Bundle:** Below-fold sections (`Branches`, `CardCarousel`, `Gallery`, `Program`, `Contact`, `Footer`) already use `next/dynamic` and `InViewMount`. Do **not** add any third-party SEO runtime packages — all metadata, sitemap, robots, and JSON-LD stay server-only with `0` bytes of client SEO library bloat.
- **Existing Test Constraints Observed:**
  - `tests/home-content-social.spec.ts` asserts visible `<body>` text on `/` does **not** contain `/community|جمعية/i`.
  - `tests/seo-sitemap-robots-t6.spec.ts` checks `115 <= description.length <= 165`, `h1Count === 1`, `canonical`, `og:locale`, and JSON-LD presence on `/`, `/events`, `/gallery`, `/gallery/albums/[slug]`, `/terms`, `/privacy`.
  - Existing Playwright tests toggle `ihyaa-locale` via `localStorage` + `cookie` + `[data-testid="language-switcher-btn"]` without expecting URL changes on `/`, `/admin/*`, or `/404`.
