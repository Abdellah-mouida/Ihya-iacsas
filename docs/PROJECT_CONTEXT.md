# Ihyaa Program — Full Project Context & Engineering Handover

> **Verification snapshot:** Reconstructed directly from the `dev` branch at commit `8af233e` (`2.8.0`). All architectural details, file paths, versions, and check outputs below were verified against the live codebase.

---

## 1. Project Overview

**Ihyaa Program** (**برنامج إحياء**) is a Moroccan bilingual (Arabic RTL default, English LTR) youth community web platform and mobile API backend. It serves as the central digital hub for discovering youth activities, exploring Moroccan branches, browsing community photo galleries and albums, registering for events, participating in real-time encrypted community chat, and managing platform operations through an RBAC-protected administrative portal.

- **Repository:** `Abdellah-mouida/Ihya-iacsas`
- **Production / Canonical URL:** `https://ihyaa.is-cool.dev` (`CANONICAL_SITE_URL`)
- **Legacy Vercel Host (308 redirected to canonical):** `ihya-iacsas.vercel.app`
- **Official Contact:** `+212 615-789337` (`0615789337`), Facebook, Instagram (`src/config/social.ts`, `src/lib/content.ts`)

---

## 2. Current Technology Stack

Verified from `package.json` (`version: "2.8.0"`):

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| **Framework** | Next.js (App Router) | `16.4.6` | Full-stack React framework, SSR, Server Actions, Route Handlers |
| **UI Runtime** | React / React DOM | `19.2.8` | Server & Client Components |
| **Language** | TypeScript | `^5` | Strict static typing |
| **Database & ORM** | PostgreSQL (Neon) + Prisma | `^6.4.1` | Serverless Postgres (`DATABASE_URL` pooled, `DIRECT_URL` direct) |
| **Authentication** | Auth.js (`next-auth`) + `@auth/prisma-adapter` | `5.0.0-beta.32` / `^2.11.3` | Credentials (bcryptjs cost 12), Email OTP, Google OAuth, JWT sessions |
| **Styling** | Tailwind CSS + `@tailwindcss/postcss` + `tw-animate-css` | `^4` / `^1.4.0` | Token-based semantic styling + 4 themes |
| **UI Primitives** | `radix-ui`, `lucide-react`, `sonner`, `class-variance-authority` | `^1.6.7` / `^1.33.0` / `^2.0.8` | Accessible dialogs, selects, icons, notifications |
| **Motion & 3D** | `framer-motion`, `gsap`, `three`, `@react-three/fiber`, `@react-three/drei`, `ogl` | `^13.1.1` / `3.13.0` / `^0.185.1` / `1.0.11` | Animations, React Bits effects, 3D hero scene, WebGL morph slider |
| **Media & Images** | `cloudinary`, `sharp`, `react-easy-crop` | `^2.11.0` / `^0.35.6` / `^6.2.4` | Image optimization, cropping, public & authenticated CDN uploads |
| **Realtime** | `ably` + custom SSE (`local`) | `^2.30.0` | Chat messaging, presence, typing, notifications |
| **Validation** | `zod` | `4.6.7` | Schema validation across Server Actions, APIs, and REST v1 |
| **Telemetry** | `@vercel/speed-insights` | `2.1.0` | Conditional Core Web Vitals on Vercel (`VERCEL=1`) |
| **Testing** | `@playwright/test`, `@axe-core/playwright` | `^1.63.0` / `^4.14.0` | E2E, unit/integration, security, accessibility, SEO, visual tests |

*(Note: `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` are present in `package.json`; PostHog was removed in commit `a8149c7`.)*

---

## 3. Architecture Overview

### 3.1 Request Lifecycle (`src/middleware.ts` & `next.config.ts`)
1. **Static Bypass:** `_next/static`, `_next/image`, `favicon.ico`, `icon.png`, `apple-icon.png`, `/images/*`, and static asset extensions skip middleware.
2. **Pass-through Endpoints:** `/llms.txt`, `/llms-full.txt`, `/api/v1/*`, and `/.well-known/*` bypass cookie middleware redirects and CSRF origin checks.
3. **Host Canonicalization & IndexNow:** Requests to `LEGACY_VERCEL_HOST` (`ihya-iacsas.vercel.app`) receive a `308` redirect to `CANONICAL_SITE_URL` (`https://ihyaa.is-cool.dev`). Requests to `/<INDEXNOW_API_KEY>.txt` return the key plain-text response.
4. **Per-Request CSP & Security Headers:** Middleware generates a fresh cryptographic `x-nonce` (`script-src 'self' 'nonce-...' 'strict-dynamic'`) forwarded to `src/app/layout.tsx`, `ThemeProvider`, and `DynamicThemeStyles`. `next.config.ts` sets `poweredByHeader: false`, `HSTS` (production), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `default-src 'none'` CSP on `/api/*`.
5. **Same-Origin CSRF Guard:** Mutating requests (`POST`, `PATCH`, `PUT`, `DELETE`) to `/api/chat/*`, `/api/admin/*`, `/api/notifications*`, `/api/upload*`, `/api/user/*`, and `/api/themes*` are rejected with `403` on cross-site `sec-fetch-site` or mismatched `Origin`.
6. **Locale Routing:** Arabic (`ar`) is default and unprefixed (`/ar/*` → `308` redirect to unprefixed path). `/en/*` rewrites internally to the unprefixed route with `x-ihyaa-locale: en` and `x-ihyaa-url-locale: en`.
7. **Legacy Redirects & Auth/Onboarding Gates:**
   - `/account*` → `308` to `/profile*`; `/admin/login` → `/login`.
   - `mustChangePassword` blocks non-`/api/auth` APIs (`403 PASSWORD_CHANGE_REQUIRED`) and redirects pages to `/change-password`.
   - Incomplete onboarding (`decideOnboardingRedirect` in `src/lib/onboarding-guard.ts`) redirects to `/onboarding` on non-exempt routes.
   - Protected user prefixes (`/settings`, `/profile`, `/change-password`, `/onboarding`, `/chat`, `/messages`, `/notifications`, `/u`) require authentication.
   - `/admin*` enforces `ADMIN` / `MODERATOR` roles, blocking `MODERATOR` from `/admin/users`, `/admin/audit`, `/admin/logs`, and `/admin/settings`.

### 3.2 Layered Business Logic Pattern
- **Services (`src/lib/services/*.ts`):** Shared domain logic, validation, authorization, audit logging, and cache revalidation (`albums.ts`, `branches.ts`, `events.ts`, `bookings.ts`, `chat.ts`, `contacts.ts`, `dashboard.ts`, `gallery-carousel.ts`, `media-upload.ts`, `notifications.ts`, `users.ts`, `auth.ts`, `admin-logs.ts`, `content.ts`).
- **Web Consumers:** Server Components (`src/app/**/page.tsx`), Server Actions (`src/app/actions/*.ts`), and internal cookie API routes (`src/app/api/**`).
- **Mobile / External REST Consumers:** Versioned REST endpoints under `src/app/api/v1/*` wrapped with `withV1()`, `requireApiActor()`, CORS origin allowlisting (`API_ALLOWED_ORIGINS`), 256 KB body limits, and DB-backed GCRA rate limiting (`checkRateLimit()`).

---

## 4. Important Directories and Files

| Path | Responsibility |
|---|---|
| `src/app/` | App Router pages (41 pages across public, auth, user, and admin surfaces), API routes, `sitemap.ts`, `robots.ts`, `llms.txt`, `llms-full.txt` |
| `src/app/actions/` | 15 Server Action modules (`albums`, `auth`, `bookings`, `branches`, `carousel`, `contacts`, `dashboard`, `events`, `gallery`, `notifications`, `themes`, `translate`, `users`, `account`, `audit`) |
| `src/app/api/v1/` | Versioned Bearer-authenticated mobile/external REST API |
| `src/components/common/` | Reusable primitives: `PageBackground`, `PageTexture`, `SiteAtmosphere`, `SmoothImage`, `PhotoZoom`, `MoroccoMap`, `UserAvatar`, `Breadcrumbs`, `PageHeader`, `IslamicLoader`, `ConfirmDialog`, `ImageCropperDialog`, `CityCombobox`, `ThemeToggle`, `LanguageSwitcher` |
| `src/components/reactbits/` | Token-aware React Bits adaptations (`FoldText`, `MorphSlider`, `SpotlightCard`, `CountUp`, `AnimatedContent`, `BlurText`, `ShinyText`, `ProfileCard`, `MagicBento`, `AnimatedList`, `ClickSpark`) |
| `src/components/sections/` | Page sections (`glass-navbar`, `hero`, `about`, `programs`, `branches`, `events-section`, `gallery-page-content`, `album-detail-content`, `footer`, etc.) |
| `src/components/admin/` | Admin panels (`admin-branches-view`, `admin-albums-panel`, `admin-users`, `admin-events`, `admin-bookings`, `admin-moderation`, `admin-logs`, etc.) |
| `src/components/chat/` | Encrypted chat UI (`chat-workspace`, friends, rooms, attachments, invites) |
| `src/lib/` | Core utilities, Prisma client, Cloudinary, Brevo email, SEO helpers, RBAC, crypto, push, rate limiting, `services/`, `branches/`, `api/v1/`, `chat/` |
| `src/data/morocco.ts` | Static Moroccan regions (`MOROCCAN_REGIONS`), provinces (`MOROCCAN_PROVINCES`), and cities (`MOROCCAN_CITIES`) dataset |
| `prisma/schema.prisma` | Authoritative database schema + 26 migrations under `prisma/migrations/` |
| `locales/` | `ar.json` & `en.json` (1,318 keys each, checked via `npm run check:i18n`) |
| `public/patterns/` | Girih/Moroccan SVG pattern assets and documentation |
| `docs/` | `dev-rules.md`, `reactbits.md`, `chat.md`, `MOBILE_API.md`, `agent-protocol.md`, `seo/` |
| `ROUTEING.md` | Detailed route, middleware, Server Action, and REST API v1 reference |
| `scripts/` | `run-test-suite.mjs`, `check-i18n.js`, `version-check.mjs`, `version-bump.mjs`, `audit-cloudinary.ts`, `seed-branches.mjs`, backfill scripts |
| `tests/` | 120+ Playwright `.spec.ts` files covering unit, integration, security, auth, chat, admin, UI, SEO, and visual regressions |

---

## 5. Database and Data Model Overview

Engine: **PostgreSQL (Neon)** with Prisma `^6.4.1` (`DATABASE_URL` pooled + `DIRECT_URL` direct).
Development guard: Tests and seed scripts enforce Neon `dev` branch (`br-hidden-wind-b20jiqxp`, `ep-bold-queen-b2qojux5`) via `assertDevBranchDatabase()` (`tests/helpers/dev-guard.ts`).

### Core Models (`prisma/schema.prisma`)
- **Identity & Auth:** `User` (roles `USER`, `MODERATOR`, `ADMIN`; `sessionVersion`, `mustChangePassword`, `onboardingCompletedAt`, `theme`, `locale`, `reduceMotion`, `chatTermsAcceptedAt`, `chatBannedAt`, `chatPublicTimeoutUntil`, optional youth profile fields), `Account`, `Session`, `VerificationToken`, `OtpVerification`.
- **Security & Ops:** `RateLimit` (DB-backed GCRA), `AuditLog`, `SystemSetting` (stores chat enabled flags & settings).
- **Events & Bookings:** `Event` (`slug`, `titleAr/En`, `descriptionAr/En`, `date`, `time`, `location`, `posterUrl`, `capacityType` `OPEN|LIMITED`, `capacity`), `Booking` (`PENDING|CONFIRMED|WAITLISTED|REJECTED`, unique `(eventId, email)` & `(eventId, userId)`), `ContactMessage`.
- **Branches:** `Branch` (`id`, `kind`: `CITY|PROVINCE|CUSTOM`, `geoId`, `nameAr`, `nameEn`, `nameArKey`, `nameEnKey`, `idempotencyKey`, `regionId`, `provinceId`, `latitude`, `longitude`, `active`, `sortOrder`, `createdById`).
  - *Important:* `Branch` currently has **no foreign-key relations** to `GalleryPhoto`, `Album`, `Event`, or any media table.
- **Gallery & Albums:** `CarouselPost`, `GalleryPhoto` (`id`, `imageUrl`, `imageWidth`, `imageHeight`, `captionAr`, `captionEn`), `Album` (`slug`, `nameAr/En`, `descriptionAr/En`, `coverPhotoId`, `published`, `sortOrder`, `createdById`), `AlbumPhoto` (`albumId`, `photoId`, `position`).
- **Chat, Social & Mobile:** `Friendship`, `Block`, `Conversation` (`PUBLIC|DM|ROOM`), `ConversationMember`, `Message` (`ciphertext`, `nonce`, `keyVersion`, `keyEpoch`, `deletedAt`, `editedAt`), `MessageAttachment` (`cloudinaryPublicId`, `thumbPublicId`, `width`, `height`, `sizeBytes`), `Invite`, `Report`, `Notification`, `ApiSession`, `ApiRefreshToken`, `PushDevice` (`ANDROID|IOS`, `expoPushToken`).

---

## 6. Authentication and Authorization

- **Auth.js v5 (`src/auth.ts`, `src/auth.config.ts`):**
  - **Providers:** Google OAuth (strict verified email check via `isVerifiedGoogleProfile`, clears unverified `passwordHash` on OAuth link to prevent pre-hijacking) and Credentials (bcrypt cost 12, dummy hash timing protection, 5 attempts / 15 min DB rate limit, temp password support).
  - **Session Strategy:** 30-day JWT with live DB verification of `User.sessionVersion` and `role`, plus `verifySessionRotationProof`.
- **Mobile/REST v1 Auth (`src/lib/api/v1/tokens.ts`, `src/lib/api/v1/guard.ts`):**
  - HS256 JWT access tokens (`API_TOKEN_SECRET`) + rotating `ApiRefreshToken` tied to `ApiSession`.
  - Temp-password login issues a restricted 15-minute `scope: "password_change_only"` token.
- **Role Authority & RBAC (`src/lib/permissions.ts`):**
  - All self-signups and OAuth logins force `role: "USER"`. No automatic admin promotion paths exist in runtime code.
  - `USER` (`events:view`), `MODERATOR` (+ content/booking/branch/chat moderation permissions), `ADMIN` (+ `dashboard:stats`, `events:delete`, `bookings:export`, `users:*`, `audit:view`, `settings:manage`).
  - Protections: No self-demotion, last `ADMIN` cannot be demoted/deleted, role changes bump `sessionVersion` and revoke `ApiSession`/`ApiRefreshToken` rows, and unauthorized attempts log `ACCESS_DENIED` to `AuditLog`.

---

## 7. Branch Architecture

- **Data & Public Queries (`src/lib/branches/public-data.ts`, `src/lib/public-catalog.ts`):**
  - `getPublicBranches()` caches active branches with `unstable_cache` (1h TTL, tag `public-home-branches`).
  - `getPublicBranchesWithSlugs()` & `getPublicBranchBySlug()` derive URL slugs via `getPublicBranchSlug()` (`geoId` → `nameEn` → `id`) with collision deduplication.
- **Public UI & Routes:**
  - Homepage `#branches` section (`src/components/sections/branches.tsx`) and `/branches` (`src/app/branches/page.tsx`) display an interactive `MoroccoMap` (`src/components/common/morocco-map.tsx`, dynamically imported on intersection/idle), region filter, live search, branch chips, and links to `/branches/[slug]`.
  - `/branches/[slug]` (`src/app/branches/[slug]/page.tsx`) shows region, province, coordinates, upcoming events matched heuristically by string (`doesEventMatchBranch(ev.location, branch)`), and the 4 static activity pillars (`ACTIVITY_CATALOG`).
  - **SEO Rule on Branch Detail:** `/branches/[slug]` sets `robots: { index: true, follow: true }` **only** when `hasCityEvents` is true; otherwise `noindex, follow`. `sitemap.ts` includes only branches with matching events.
- **Admin Management (`/admin/branches`, `src/components/admin/admin-branches-view.tsx`, `src/lib/services/branches.ts`):**
  - Supports search, region filter, pagination, active toggle, delete, create/edit modal with `CITY` (`MOROCCAN_CITIES` picker) vs. `CUSTOM` mode, interactive `MoroccoMap` pin placement, automatic region inference (`suggestMoroccoRegionService`), idempotency keys, and conflict detection (name, `geoId`, haversine distance).
- **Gallery / Media Readiness:**
  - Currently **zero branch-media association** exists in `schema.prisma` or UI.
  - Local untracked archive `public/ihyaa-taroudant-branch-images.zip` (676 KB) contains 6 `.webp` photos (`taroudant-prayer-football-field.webp`, `taroudant-football-team-group-photo.webp`, `taroudant-football-player-yellow-bib.webp`, `taroudant-members-social-gathering.webp`, `taroudant-community-embrace.webp`, `taroudant-hospitality-tea-service.webp`) plus `manifest.json` and `README.md` for a separate upcoming migration task.

---

## 8. Design System and Themes

- **Themes (`src/app/globals.css`, `src/lib/theme-constants.ts`):**
  - Four themes: `light` (warm cream `oklch(0.985 0.01 85)`), `sunset` (Moroccan ochre/terracotta), `amoled` (pure black `oklch(0 0 0)`), and `black` (deep charcoal `oklch(0.12 0.005 260)`).
  - *Important correction:* Despite references elsewhere to `#3D8BFF`, `#3D8BFF` does **not** exist in the codebase. The actual design tokens use OKLCH brand emerald/green, brass, and gold accents (`--main`, `--primary`, `--brass`, `--gold`, `--emerald`) via semantic CSS variables (`bg-background`, `text-foreground`, `bg-card`, `text-muted-foreground`, `border-border`).
- **Typography (`src/app/layout.tsx`, `src/app/globals.css`):**
  - `Montserrat` (`--font-latin`) primary UI/display/heading font globally.
  - `IBM_Plex_Sans_Arabic` (`--font-arabic-base`) Arabic webfont fallback.
  - `Amiri` (`--font-quran-base`, `.font-quran`) Bold 700 for Uthmani Quranic verses.
  - `html[lang="ar"]` zeroes `letter-spacing` for connected Arabic glyphs.
- **5-Layer Stacking & Atmospheric Patterns (`SiteAtmosphere`, `PageBackground`, `PageTexture`, `Texture`):**
  - Local stacking context (`relative isolate overflow-hidden`), strictly non-negative layers (`z-0` base fill, `z-[1]` media/image, `z-[2]` SVG texture pattern inheriting `--texture-color` & `--texture-opacity`, `z-[3]` vignettes/gradients, `z-10` content).
  - Glassmorphism surfaces (`.glass`, `.glass-strong`) with low-power fallbacks (`data-perf="low"`, `useLowPower`, `prefers-reduced-motion`).
- **Navigation (`src/components/sections/glass-navbar.tsx`, `glass-navbar-pill.tsx`):**
  - Fixed pill navbar with IntersectionObserver transparency transition, single sliding Framer Motion `layoutId="active-nav-pill"`, `aria-current="page"`, responsive `More` menu (`lg..2xl`), Cmd/Ctrl+K search dialog, live notification/new-event dots. Theme/language switchers appear in navbar for guests and live under `/settings` for authenticated users.
- **React Bits (`docs/reactbits.md`, `components.json`):**
  - Registry support (`@shadcn`, `@aceternity`, `@magicui`, `@react-bits`) plus custom token-aware components (`data-rb` markers) including `FoldText`, `MorphSlider`, `SpotlightCard`, `CountUp`, `AnimatedContent`, `BlurText`, `ShinyText`, `ProfileCard`, `MagicBento`, `AnimatedList`, and `ClickSpark`.

---

## 9. Internationalization (i18n)

- **Locales:** Arabic (`ar`, default, unprefixed, `dir="rtl"`) and English (`en`, `/en/*` prefix, `dir="ltr"`).
- **Dictionaries:** `locales/ar.json` and `locales/en.json` (1,318 keys verified at 100% parity by `npm run check:i18n` / `scripts/check-i18n.js`).
- **Runtime:** `LocaleProvider` (`src/i18n/locale-provider.tsx`) wrapped with Radix `DirectionProvider`; `getRequestLocaleState()` resolves locale server-side from middleware headers/cookies.

---

## 10. SEO Architecture

- **Core Foundation (`src/lib/seo.ts`, `src/lib/seo-constants.ts`):**
  - `buildPageMetadata()` emits `<title>`, description, canonical URL, reciprocal `hreflang` (`ar`, `en`, `x-default`), OpenGraph, Twitter cards, and search verification tags (`GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION`, `YANDEX_VERIFICATION`).
  - JSON-LD helpers (`src/components/seo/json-ld.tsx`): `Organization`, `WebSite`, `WebPage`, `CollectionPage`, `Event`, `ImageGallery`, `Place` (for branches), and `BreadcrumbList`.
- **Dynamic Sitemap (`src/app/sitemap.ts`):**
  - Emits bilingual entries with `alternates.languages` for static public pages (`/`, `/about`, `/activities`, `/events`, `/gallery`, `/branches`, `/contact`, `/privacy`, `/terms`), `/activities/[slug]`, events, event-matched active branches, and published albums.
- **Robots & AI Discovery (`src/app/robots.ts`, `src/app/llms.txt/route.ts`, `src/app/llms-full.txt/route.ts`):**
  - Preview deployments (`VERCEL_ENV === "preview"`) block all crawlers.
  - Production allows search & AI retrieval bots (`Googlebot`, `Bingbot`, `OAI-SearchBot`, `ChatGPT-User`, `Claude-SearchBot`, `PerplexityBot`) on public paths while blocking training scrapers (`GPTBot`, `ClaudeBot`, `Google-Extended`, `CCBot`) and private/auth routes (`/admin`, `/api`, `/search`, `/profile`, `/settings`, `/chat`, `/messages`, `/notifications`, `/onboarding`, `/book`, `/u/`, `/login`, `/signup`, etc.).
  - `llms.txt` and `llms-full.txt` provide structured public knowledge endpoints.
- **IndexNow (`src/lib/indexnow.ts`):** Submits updated public URLs on branch/content changes when `INDEXNOW_API_KEY` is configured.

---

## 11. Infrastructure and Integrations

- **Hosting:** Vercel (production domain `https://ihyaa.is-cool.dev`, Speed Insights enabled when `VERCEL=1`).
- **Database:** Neon Serverless PostgreSQL (`DATABASE_URL` pooled, `DIRECT_URL` direct).
- **Media / Cloudinary (`src/lib/cloudinary.ts`, `src/lib/services/media-upload.ts`):**
  - Supports `CLOUDINARY_URL` or `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` with IPv4 `keepAlive` HTTPS agent.
  - Public uploads (`ihyaa-gallery`, `ihyaa-carousel`, `ihyaa-uploads`, `ihyaa-profiles`, `ihyaa-covers`) use `sharp` (auto-rotate, max 1920px, WebP q86) for admin gallery/carousel and HMAC-signed `uploadProof` for profile images.
  - Chat `MessageAttachment` uses `type: "authenticated"` uploads and 10-minute signed download URLs (`getSignedAuthenticatedImageUrl`).
- **Transactional Email (`src/lib/email.ts`):** Brevo REST API v3 (`BREVO_API_KEY`, sender `no-reply@ihyaa.is-cool.dev`), gated by `shouldBlockOutboundEmail` in test mode / `@example.test`.
- **Chat Encryption & Realtime (`src/lib/chat/crypto-core.ts`, `src/lib/chat/realtime/`):**
  - AES-256-GCM at rest with HKDF subkeys (`CHAT_ENCRYPTION_KEY` + version/epoch rotation).
  - Realtime switches via `CHAT_REALTIME_PROVIDER` (`local` SSE vs. `ably` via `ABLY_API_KEY`).
- **Mobile Push (`src/lib/push.ts`):** Expo Push API (`EXPO_ACCESS_TOKEN`) with `after()` scheduling, 30s chat coalescing, 60/hr rate limit, active-connection skip, and automatic `DeviceNotRegistered` cleanup.

---

## 12. Testing Infrastructure

- **Configuration:** `playwright.config.ts` (Chromium default + `firefox-about` and `webkit-about`; `workers: 1`; `IHYAA_TEST_MODE=1`; `PLAYWRIGHT_TEST=1`; auto-cleans output artifacts on exit).
- **Suite Runner (`scripts/run-test-suite.mjs`):**
  - `npm run test:unit`, `npm run test:security`, `npm run test:auth`, `npm run test:chat`, `npm run test:admin`, `npm run test:ui`, `npm run test:visual`, `npm run test:fast`
  - `npm run seo:check` (6 targeted Playwright SEO/IA specs)
  - `npx tsc --noEmit`, `npm run lint`, `npm run check:i18n`, `npm run version:check`
- **GitHub Actions (`.github/workflows/ci.yml`):** Runs on push/PR to `main`/`dev` (Node 22): `npm ci`, `tsc --noEmit`, `lint`, `check:i18n`, `npm audit --omit=dev --audit-level=critical`, and `npm run build`.
- **Current Verified Check Results (at `8af233e`):**
  - `npx tsc --noEmit` — **Passed** (0 errors)
  - `npm run lint` — **Passed** (0 errors, 21 pre-existing warnings)
  - `npm run check:i18n` — **Passed** (1,318 keys matched)
  - `npm run version:check` — **Passed** (`2.8.0` synced)
  - `node scripts/run-test-suite.mjs --check-coverage` — **Failed (exit 1)**: 10 test specs are unassigned to any suite in `SUITES`.

---

## 13. Git and Release Conventions

- **Active Branches:** `dev` (`8af233e`, pushed to `origin/dev`), `main` (`e3d407b`, PR #29). Never push/merge to `main` without explicit instruction.
- **Commit Format (`docs/dev-rules.md` A2):** Short conventional commits (`feat:`, `fix:`, `style:`, `refactor:`, `perf:`, `chore:`, `docs:`, `test:`, `build:`), no task tags (`[T3]`, `[NN-Tx]`), no AI/tool attribution, no `--no-verify`.
- **Versioning (`docs/dev-rules.md` A6):** Mandatory **one version bump per push** on `2.x.x` (`npm run version:bump -- patch|minor` + `npm run version:check`). `package.json` is the single source of truth.

---

## 14. Current Development Status

- **Working Tree (`dev` @ `8af233e`):**
  - Modified (uncommitted): `locales/ar.json` (1-line wording tweak on `footer.made`: `"صُنع بواسطة MDX"` → `"صُنع من قبل MDX"`).
  - Untracked: `public/ihyaa-taroudant-branch-images.zip`, `docs/temp-report.md`, `docs/seo.7z`.
- **Recent Milestone:** Version `2.8.0` released on `dev`; recent work unified Montserrat + Amiri Bold typography, AI discovery (`llms.txt`, `robots.ts`), SEO IA pages (`/about`, `/activities`, `/branches`, `/contact`, `/search`), and removed PostHog.

---

## 15. Known Technical Debt & Findings (Ranked)

1. **[High — Safety/Ops] `scripts/audit-cloudinary.ts` auto-deletes orphans:** Running `npm run audit:cloudinary` immediately destroys unreferenced Cloudinary assets in `ihyaa-events`, `ihyaa-gallery`, `ihyaa-carousel`, and `ihyaa-uploads` without a `--dry-run` flag, and omits `ihyaa-profiles` and `ihyaa-covers`.
2. **[High — Data Model Gap] Branches lack media/event relations:** `Branch` has no FK links to `GalleryPhoto`, `Album`, or `Event`. Branch detail pages match events via string normalization (`doesEventMatchBranch`), which is fragile for bilingual/custom locations and blocks structured branch photo galleries until modeled.
3. **[Medium — Testing Coverage & CI Gap]**
   - `node scripts/run-test-suite.mjs --check-coverage` fails because 10 specs (`album-stack-t2`, `gallery-grid-size-t1`, `navbar-responsive`, `one-texture-every-page-t3`, `security-gallery-albums-t5`, `security-sanitize-regex-t5`, `seo-sitemap-robots-t6`, `site-icons-manifest-t4`, `typography-regression`, `ui-responsive-stability`) are missing from `SUITES`.
   - `.github/workflows/ci.yml` validates build/lint/typecheck/i18n/audit, but does not run Playwright suites (`unit`, `security`, `seo:check`).
4. **[Medium — SEO Branch Indexing Policy]** `/branches/[slug]` is `noindex` whenever no active/upcoming `Event` matches the branch location string, which keeps active Moroccan branches without current events out of search indexation unless enriched with branch-specific media/content.
5. **[Low — Documentation & Hygiene]**
   - `ROUTEING.md` Section 8 Master Route Inventory is missing newer public IA pages (`/about`, `/activities`, `/branches`, `/contact`, `/search`) listed in Section 3.
   - `public/patterns/README.md` / comments reference a central radial texture dim that `PageTexture` no longer implements (`--texture-dim` tokens remain in `src/styles/texture.css`).
   - 21 pre-existing ESLint warnings remain across app and test files.
   - Historical migration `prisma/migrations/20261015120000_add_roles_audit_log_system_settings/migration.sql` promoted the oldest verified user (already mitigated in runtime auth/signup).
   - Untracked working files (`locales/ar.json` edit, `docs/temp-report.md`, `docs/seo.7z`, `public/ihyaa-taroudant-branch-images.zip`) need disposition when starting the next task.

---

## 16. Important Development Constraints

- **Hardware / Memory:** Local environment has ~3.8 GB total RAM (~300 MB `MemAvailable`, ~4.8 GB swap free). Per `docs/dev-rules.md` (A5), **do not spawn subagents** when `< 3 GB` RAM is available, run `next build` singly with `NODE_OPTIONS="--max-old-space-size=2048"`, and delegate heavy Playwright runs to GitHub Actions.
- **Database Safety:** Never run tests, seeds, or destructive DDL/DML against Neon production (`br-curly-snow-b2rlthfo` / `ep-square-shape-b24sp3s3`). Always target Neon `dev` (`br-hidden-wind-b20jiqxp`).
- **Design & i18n Fidelity:** Maintain 4 themes (AMOLED pure black), 5-layer stacking (`relative isolate`, non-negative z-indexes), `320px` responsiveness, `prefers-reduced-motion`, 100% `ar.json`/`en.json` parity, and `npm run seo:check` for public surface changes.

---

## 17. Recommended Next Priorities

1. **Taroudant Branch Image Migration & Branch-Media Architecture (next scheduled task):** Design the schema/UI association between `Branch`, `Album` / `GalleryPhoto` (and/or `BranchPhoto`), upload the 6 Taroudant `.webp` images from `public/ihyaa-taroudant-branch-images.zip` to Cloudinary, and render branch-specific photography cleanly on `/branches/[slug]` (and enrich SEO/indexability).
2. **Test Suite Registry & CI Hardening:** Register the 10 orphaned Playwright `.spec.ts` files in `scripts/run-test-suite.mjs` so `--check-coverage` passes, and wire non-heavy / CI-safe Playwright suites (`unit`, `seo:check`, `security`) into GitHub Actions.
3. **Cloudinary Audit Safety:** Add explicit `--dry-run` default (report-only per `AGENTS.md`) and include `ihyaa-profiles` / `ihyaa-covers` in `scripts/audit-cloudinary.ts`.
4. **Clean Up Local Working State:** Decide whether to commit or revert the 1-line `locales/ar.json` edit, and handle `docs/temp-report.md` / `docs/seo.7z`.
