# ROUTEING.md — Ihyaa Program (`dev` Branch)

Complete, code-verified routing, API, Server Action, middleware, and external integration reference for the **`dev`** branch of the Ihyaa Program web platform (`Next.js 16.4.6` App Router, React 19, NextAuth v5, Prisma 6 + PostgreSQL/Neon).

---

## 1. Architecture & Request Lifecycle Overview

Requests enter through `src/middleware.ts` before reaching App Router pages, internal cookie-authenticated Route Handlers, Server Actions, or versioned external REST endpoints under `/api/v1/*`:

1. **Static & Media Bypass (`config.matcher`)**:
   `_next/static`, `_next/image`, `favicon.ico`, `icon.png`, `apple-icon.png`, `/images/*`, and static extensions (`svg|png|jpg|jpeg|gif|webp|avif|ico`) skip middleware completely.
2. **External REST API & App Link Bypass (`/api/v1/*`, `/.well-known/*`)**:
   Middleware immediately returns `NextResponse.next()` for `/api/v1/*` and `/.well-known/*` so Bearer-authenticated clients (mobile, React SPA, external services) and iOS/Android Universal/App Link verifiers are never redirected to `/login` or `/onboarding`, and never blocked by cookie-session CSRF origin checks. Security for `/api/v1/*` is enforced per handler via `withV1()`, `requireApiActor()`, `handleCorsPreflight()`, 256 KB JSON size limits (`readJsonTextWithLimit`), Zod schemas, and atomic GCRA `checkRateLimit()`.
3. **Per-Request Nonce CSP & Security Headers (`src/middleware.ts`, `next.config.ts`)**:
   Every page response receives a fresh cryptographic `x-nonce` header and a strict `Content-Security-Policy` (`script-src 'self' 'nonce-<nonce>' 'strict-dynamic'`, without `'unsafe-inline'`), forwarded to `src/app/layout.tsx`, `ThemeProvider`, and `DynamicThemeStyles`. `/api/*` routes receive `default-src 'none'; frame-ancestors 'none'; base-uri 'none'`. Production builds also enforce `Strict-Transport-Security`.
4. **Cross-Origin Mutation CSRF Guard (Internal Cookie APIs)**:
   `POST`, `PATCH`, `PUT`, and `DELETE` requests to `/api/chat/*`, `/api/admin/*`, `/api/notifications*`, `/api/upload*`, `/api/user/*`, and `/api/themes*` are rejected with `403` when `sec-fetch-site: cross-site` or when the `Origin` header host does not match `x-forwarded-host` / `host`.
5. **Legacy Redirects**:
   - `/account` & `/account/*` → `308` permanent redirect to `/profile` / `/profile/*` (preserving query string).
   - `/admin/login` → redirect to `/login?callbackUrl=<safeNext>` (validated via `isSafeRelativeUrl`, rejecting `//`, `/\`, control chars, and auth loops; defaults to `/admin`).
6. **Temporary-Password Gate (`mustChangePassword`)**:
   Authenticated users with `mustChangePassword === true` are blocked before onboarding or app access: non-`/api/auth` internal APIs return `403 PASSWORD_CHANGE_REQUIRED`, and non-exempt pages redirect to `/change-password`. On `/api/v1/*`, temp-password login issues a 15-minute `scope: "password_change_only"` JWT (`refreshToken: null`) valid **only** for `/api/v1/auth/change-password` and `/api/v1/auth/logout`; `/api/v1/auth/refresh` and all other endpoints reject with `403 PASSWORD_CHANGE_REQUIRED`.
7. **Onboarding Gate (`decideOnboardingRedirect` in `src/lib/onboarding-guard.ts`)**:
   Authenticated users with `onboardingComplete !== true` on non-exempt pages are redirected to `/onboarding` (preserving `callbackUrl`). `/api/*`, `/onboarding`, `/login`, `/signup`, `/verify-email`, `/forgot-password`, `/reset-password`, `/change-password`, `/privacy`, `/terms`, and `/403` are exempt.
8. **Public Auth Route Guard (`/login`, `/signup`, `/forgot-password`, `/reset-password`)**:
   Already-authenticated users are redirected to a safe `callbackUrl` or `/`.
9. **Protected User & Admin Route Enforcement**:
   - **Protected user prefixes**: `/settings`, `/profile`, `/change-password`, `/onboarding`, `/chat`, `/messages`, `/notifications`, `/u` → unauthenticated requests redirect to `/login?callbackUrl=...`.
   - **Admin prefixes (`/admin*`)**: unauthenticated → `/login?callbackUrl=...`; role `USER` → `/403`; role `MODERATOR` → `/403` on `/admin/users`, `/admin/audit`, `/admin/logs`, `/admin/settings`.
   - **Trusted Proxy IP & Rate Limiting**: `extractClientIpFromHeaders()` (`src/lib/request-ip.ts`) ignores forwarding headers unless `VERCEL=1` or `TRUST_PROXY_HEADERS=true` (+ optional `TRUSTED_PROXY_IPS`), validates syntax via `isIP`, and falls back to `directPeerIp` or `127.0.0.1`. `checkRateLimit()` (`src/lib/rate-limit.ts`) uses an atomic PostgreSQL GCRA continuous sliding-rate UPSERT with fail-closed default.
   - **Defense-in-depth**: Every Server Action and Route Handler also re-verifies live authentication, `User.mustChangePassword`, `User.sessionVersion`, DB `role`, and `can(role, permission)` independently of middleware.

---

## 2. Role-Based Access Control (RBAC) Matrix

Defined in `src/lib/permissions.ts`:

| Role | Granted Permissions |
|---|---|
| `USER` | `events:view` |
| `MODERATOR` | `events:view`, `events:create`, `events:update`, `bookings:view`, `bookings:manage`, `gallery:manage`, `albums:manage`, `carousel:manage`, `contacts:view`, `contacts:manage`, `branches:manage`, `chat:moderate` |
| `ADMIN` | All `MODERATOR` permissions + `dashboard:stats`, `events:delete`, `bookings:export`, `users:view`, `users:manage_roles`, `users:delete`, `audit:view`, `settings:manage` |

Role escalation protection:
- Every new signup / Google OAuth login is forced to `USER`.
- No self-demotion; last remaining `ADMIN` cannot be demoted or deleted (`src/lib/services/users.ts`, `src/app/actions/users.ts`).
- Role updates increment `User.sessionVersion` and revoke all active `ApiSession` and `ApiRefreshToken` records.

---

## 3. Frontend Page Routes (`src/app/**/page.tsx`)

| Route | Auth / Access | Onboarding | Purpose |
|---|---|---|---|
| `/` | Public | No | Landing page (program overview, carousel, gallery preview, events, contact) |
| `/about` | Public | No | Mission, Islamic values, four activity pillars, and Moroccan branch footprint |
| `/activities` | Public | No | Public youth activity pillars hub |
| `/activities/[slug]` | Public | No | Detailed activity pillar page (`gatherings`, `outings`, `dialogues`, `training`) |
| `/events` | Public | No | Public upcoming & past events listing |
| `/events/[slug]` | Public | No | Individual event details, Event JSON-LD schema, and booking link |
| `/events/[slug]/book` | Public page (booking requires login + onboarding) | Booking gated | Event booking form by slug |
| `/events/majlis-ihyaa/book` | Public page (booking requires login + onboarding) | Booking gated | Dedicated booking route for Majlis Ihyaa |
| `/book` | Public page (booking requires login + onboarding) | Booking gated | Direct booking page for the default/featured active event |
| `/gallery` | Public | No | Phone-style date-grouped photo gallery & albums (`?view=photos\|albums`) |
| `/gallery/albums/[slug]` | Public (drafts require `albums:manage`) | No | Published album photo grid ordered by position |
| `/branches` | Public | No | Interactive Morocco map and active Ihyaa branches directory |
| `/branches/[slug]` | Public | No | Regional & city branch detail page with related activities and events |
| `/contact` | Public | No | Public contact page, inquiry form, phone, and official social links |
| `/search` | Public (`noindex, follow`) | No | Multilingual Arabic/English internal site search results page |
| `/privacy` | Public | No | Privacy policy |
| `/terms` | Public | No | Terms of service |
| `/403` | Public | No | Forbidden / insufficient permissions page |
| `/login` | Guest-only (redirects if signed in) | No | Email/password & Google OAuth login |
| `/signup` | Guest-only (redirects if signed in) | No | User registration (always `USER`) |
| `/verify-email` | Public | No | Email OTP verification |
| `/forgot-password` | Guest-only (redirects if signed in) | No | Password reset request & OTP reset |
| `/onboarding` | Authenticated | Required if incomplete | Complete profile (`name`, `city`, `age`, `termsAccepted`) |
| `/profile` | Authenticated | Enforced if incomplete | User profile, bio, city, bookings history, cancel booking |
| `/settings` | Authenticated | Enforced if incomplete | Theme, cover image, privacy settings, account deletion |
| `/change-password` | Authenticated | No (allowed during `mustChangePassword`) | Change password (revokes web & API sessions) |
| `/notifications` | Authenticated | Enforced if incomplete | Notification inbox & read controls |
| `/u/[id]` | Authenticated | Enforced if incomplete | Public member profile view (respects profile fields & privacy settings) |
| `/chat` | Authenticated | Enforced if incomplete | Public chat workspace; redirects `?conversation=<id>` / `?c=<id>` to `/messages` for DMs/rooms |
| `/chat/invite/[token]` | Authenticated | Enforced if incomplete | Preview & accept/decline chat room link invite (`conversationHref` target) |
| `/messages` | Authenticated | Enforced if incomplete | Private DMs & rooms (`?tab=friends|rooms&conversation=<id>`) with history sync & neutral not-found state |
| `/admin` | `ADMIN` or `MODERATOR` | Enforced if incomplete | Admin overview (`ADMIN` sees `dashboard:stats` + minimal recent bookings; `MODERATOR` sees navigation/ops only) |
| `/admin/bookings` | `ADMIN` or `MODERATOR` | Enforced if incomplete | Review, approve, reject, promote, delete bookings |
| `/admin/events` | `ADMIN` or `MODERATOR` | Enforced if incomplete | Create/edit/toggle/delete events |
| `/admin/gallery` | `ADMIN` or `MODERATOR` | Enforced if incomplete | Upload/manage gallery photos |
| `/admin/carousel` | `ADMIN` or `MODERATOR` | Enforced if incomplete | Manage homepage carousel posts |
| `/admin/contacts` | `ADMIN` or `MODERATOR` | Enforced if incomplete | Read & delete contact form submissions |
| `/admin/branches` | `ADMIN` or `MODERATOR` | Enforced if incomplete | Manage branches |
| `/admin/moderation` | `ADMIN` or `MODERATOR` | Enforced if incomplete | Chat moderation dashboard (reports, bans, timeouts, global kill-switch) |
| `/admin/users` | `ADMIN` only (`MODERATOR` → `/403`) | Enforced if incomplete | Manage users, roles, deletion/anonymization, user audit logs |
| `/admin/logs` | `ADMIN` only (`MODERATOR` → `/403`) | Enforced if incomplete | Platform activity & security audit logs |

---

## 4. Internal Cookie-Authenticated REST APIs (`src/app/api/*`, excluding `/api/v1/*`)

All mutating routes below require a valid NextAuth cookie session and pass the middleware cross-origin CSRF guard.

| Method(s) | Path | Auth / Permission | Purpose |
|---|---|---|---|
| `GET` | `/.well-known/assetlinks.json` | Public | Android App Links Digital Asset Links JSON (`ANDROID_APP_PACKAGE`, `ANDROID_SHA256_CERT_FINGERPRINTS`) |
| `GET` | `/.well-known/apple-app-site-association` | Public | iOS Universal Links AASA JSON (`APPLE_APP_ID`) |
| `GET`, `POST` | `/api/auth/[...nextauth]` | Public / NextAuth | Auth.js v5 session, CSRF, credentials & Google OAuth callbacks |
| `GET` | `/api/themes` | Public (read-only) | Active theme metadata list |
| `GET` | `/api/search` | Public (rate-limited `60/60s`) | Multilingual Arabic/English search across public events, activities, branches, published albums, and pages |
| `POST` | `/api/upload` | Authenticated | Upload validated image (magic bytes + rate limit) to Cloudinary; returns `{ url, publicId, uploadProof }` |
| `GET`, `PATCH` | `/api/user/preferences` | Authenticated | Get/update theme & cover image (requires HMAC `uploadProof` for cover changes) |
| `PATCH` | `/api/user/privacy` | Authenticated | Update `friendRequestPolicy`, `showOnlineStatus`, `showFriendCount` |
| `GET`, `PATCH` | `/api/notifications` | Authenticated | List notifications & mark all read |
| `GET` | `/api/notifications/summary` | Authenticated | Unread notification summary count |
| `GET`, `PATCH` | `/api/notifications/[id]` | Authenticated (owner) | Read/mark single notification read |
| `POST` | `/api/chat/attachments` | Authenticated + chat terms | Upload & sanitize DM/room image attachment (magic bytes + `sharp` WebP + EXIF strip -> authenticated Cloudinary) |
| `GET` | `/api/chat/attachments/[id]/url` | Authenticated + conversation member | Issue 10-minute signed Cloudinary URL (`?variant=thumb\|full`) |
| `POST` | `/api/chat/terms` | Authenticated | Accept chat terms |
| `GET` | `/api/chat/unread` | Authenticated + chat terms | Unread message & friend request badge counts |
| `GET`, `POST` | `/api/chat/friends` | Authenticated + chat terms | Friends dashboard & friend/block actions |
| `GET` | `/api/chat/users/search` | Authenticated + chat terms | Search users by name prefix |
| `GET` | `/api/chat/conversations` | Authenticated + chat terms | List user conversations |
| `POST` | `/api/chat/conversations/dm` | Authenticated + chat terms | Open/create DM conversation |
| `GET` | `/api/chat/conversations/[id]/key` | Authenticated + member | Export HKDF-derived conversation key material (`keyVersion`, `keyEpoch`, `keys`) |
| `POST` | `/api/chat/conversations/[id]/delivered` | Authenticated + member | Record monotonic delivery ack (`lastDeliveredAt`) |
| `POST` | `/api/chat/conversations/[id]/read` | Authenticated + member | Mark conversation read |
| `PATCH` | `/api/chat/conversations/[id]/mute` | Authenticated + member | Mute/unmute conversation |
| `GET`, `POST` | `/api/chat/messages` | Authenticated + member | Paginate or send encrypted messages |
| `GET`, `PATCH`, `DELETE` | `/api/chat/messages/[id]` | Authenticated + member/author | Read, edit, or delete message |
| `POST` | `/api/chat/reports` | Authenticated + chat terms | Report chat message |
| `POST` | `/api/chat/rooms` | Authenticated + chat terms | Create group chat room |
| `GET`, `PATCH`, `DELETE` | `/api/chat/rooms/[id]` | Authenticated + member/owner | Room details, update settings, delete room |
| `POST` | `/api/chat/rooms/[id]/leave` | Authenticated + member | Leave room |
| `POST` | `/api/chat/rooms/[id]/transfer` | Authenticated + room owner | Transfer room ownership |
| `DELETE` | `/api/chat/rooms/[id]/members/[memberId]` | Authenticated + room owner | Remove room member |
| `POST` | `/api/chat/rooms/[id]/invites` | Authenticated + member | Create direct or link room invite |
| `DELETE` | `/api/chat/invites/item/[inviteId]` | Authenticated + inviter/owner | Revoke room invite |
| `POST` | `/api/chat/invites/message/[inviteId]/respond` | Authenticated + invitee | Accept/decline direct message invite |
| `GET` | `/api/chat/invites/link/[token]` | Authenticated | Inspect link invite metadata |
| `POST` | `/api/chat/invites/link/[token]/respond` | Authenticated + chat terms | Accept/decline link invite |
| `GET` | `/api/chat/realtime/token` | Authenticated | Issue short-lived realtime subscription token |
| `GET` | `/api/chat/realtime/stream` | Realtime token | Local SSE realtime event stream |
| `POST` | `/api/chat/realtime/typing` | Authenticated + member | Broadcast typing indicator |
| `GET`, `POST` | `/api/chat/realtime/presence` | Authenticated | Read online users / update presence |
| `GET` | `/api/chat/realtime/backfill` | Authenticated + member | Backfill missed messages since cursor |
| `GET` | `/api/admin/moderation` | `chat:moderate` | Moderation dashboard (reports, timeouts, bans, settings) |
| `PATCH` | `/api/admin/moderation/settings` | `chat:moderate` | Toggle global chat enabled/disabled |
| `PATCH` | `/api/admin/moderation/reports/[id]` | `chat:moderate` | Resolve/dismiss chat report |
| `DELETE` | `/api/admin/moderation/messages/[id]` | `chat:moderate` | Moderate-delete public chat message |
| `DELETE` | `/api/admin/moderation/attachments/[id]` | `chat:moderate` | Moderate-delete chat attachment & purge Cloudinary assets |
| `POST` | `/api/admin/moderation/users/[id]/ban` | `chat:moderate` | Ban/unban user from chat |
| `POST` | `/api/admin/moderation/users/[id]/timeout` | `chat:moderate` | Timeout user from public chat |

---

## 5. Server Actions (`src/app/actions/*.ts`)

Used by Next.js Client Components with NextAuth cookie session validation (`auth()`, `requirePermission()`, `checkRateLimit()`, Zod validation):

| File | Exported Actions | Authorization |
|---|---|---|
| `auth.ts` | `signUpWithCredentials`, `verifyAccountEmail`, `resendAccountVerificationOtp`, `requestPasswordReset`, `changePassword`, `getOnboardingProfile`, `completeOnboarding` | Public (rate-limited) for signup/OTP/reset; Authenticated for `changePassword` (revokes NextAuth + `ApiSession`) and onboarding |
| `account.ts` | `getUserAccountData`, `updateUserProfile`, `updateUserAvatar`, `cancelUserBooking`, `deleteOwnAccount` | Authenticated owner only; `updateUserAvatar` validates magic bytes; `cancelUserBooking` uses `FOR UPDATE` waitlist promotion |
| `bookings.ts` | `getBookingUserState`, `createAuthenticatedBooking`, `isEventBookedByVisitor`, `getBookings`, `approveBooking`, `rejectBooking`, `promoteWaitlistBooking`, `deleteBooking` | `createAuthenticatedBooking` requires auth + onboarding; admin actions require `bookings:view` / `bookings:manage` |
| `events.ts` | `getEvents`, `getPublicEvents`, `getEventById`, `createEvent`, `updateEvent`, `toggleEventStatus`, `deleteEvent` | Public reads filtered; create/update/toggle require `events:create` / `events:update`; delete requires `events:delete` |
| `gallery.ts` | `getGalleryPhotos`, `getPublicGalleryPhotos`, `getPublicGalleryPhotosByCursor`, `createGalleryPhoto`, `updateGalleryPhoto`, `deleteGalleryPhoto` | Public reads; mutations require `gallery:manage` |
| `albums.ts` | `getPublicAlbums`, `getPublicAlbumDetail`, `getAdminAlbums`, `getAdminAlbumDetail`, `createAdminAlbum`, `updateAdminAlbum`, `updateAdminAlbumPhotos`, `deleteAdminAlbum`, `searchAdminGalleryPhotosForPicker` | Public published reads (drafts require `albums:manage`); all admin actions require `albums:manage` + audit logs |
| `carousel.ts` | `getCarouselPosts`, `createCarouselPost`, `updateCarouselPost`, `toggleCarouselActive`, `deleteCarouselPost` | Active-only reads public; `onlyActive = false` & mutations require `carousel:manage` |
| `contacts.ts` | `submitContactMessage`, `getContactMessages`, `deleteContactMessage` | `submitContactMessage` public + rate-limited (`5/600s`); list/delete require `contacts:view` / `contacts:manage` |
| `users.ts` | `getAdminUsers`, `updateUserRole`, `deleteOrAnonymizeUser`, `getUserAuditLogs` | `users:view`, `users:manage_roles`, `users:delete`, `audit:view` (`ADMIN` only); atomic last-admin `FOR UPDATE` lock; revokes `ApiSession` on role change or anonymization |
| `branches.ts` | `getAdminBranches`, `createBranch`, `updateBranch`, `setBranchActive`, `deleteBranch` | `branches:manage` |
| `audit.ts` | `getAdminAuditLogs` | `audit:view` (`ADMIN` only) |
| `dashboard.ts` | `getDashboardStats` | `ADMIN` only (`dashboard:stats`) |
| `notifications.ts` | `respondToFriendRequestNotification` | Authenticated, verified email, no pending `mustChangePassword`, onboarded, chat-enabled, non-banned recipient (`30/60s` rate limit) |
| `themes.ts` | `getThemes` | Public |
| `translate.ts` | `translateText` | Authenticated admin helper (`requirePermission("events:create")` + `30/300s` rate limit + 500-char cap) |

---

## 6. External Versioned REST API (`/api/v1/*`)

Designed for mobile apps, React SPAs, and third-party integrations. Built on the shared service layer (`src/lib/services/*`) with strict separation from cookie auth.

### 6.1 Security, Token & Header Contract

- **Base path**: `/api/v1`
- **Authentication**: `Authorization: Bearer <accessToken>` (HS256 JWT signed with `API_TOKEN_SECRET`, min 32 chars, `15m` TTL). Every `requireApiActor()` call verifies signature, `iss`/`aud`/`token_type: "api_access"`, `scope` (`"full"` vs `"password_change_only"`), `ApiSession` non-revoked/non-expired, and live `User.sessionVersion`, `User.mustChangePassword`, and `role` in PostgreSQL. Users with `mustChangePassword: true` receive `scope: "password_change_only"`, `refreshToken: null`, and are blocked (`403 PASSWORD_CHANGE_REQUIRED`) from all `/api/v1/*` routes except `/api/v1/auth/change-password` and `/api/v1/auth/logout`.
- **Refresh Tokens**: Opaque 48-byte tokens stored SHA-256 hashed in `ApiRefreshToken` (`30d` TTL), bound to `ApiSession` + `familyId`. Refresh rotates atomically (`usedAt` + `replacedById`) and rejects `mustChangePassword: true` users (`403 PASSWORD_CHANGE_REQUIRED`). Reusing a rotated/revoked token revokes the entire token family + session (`REUSE_DETECTED`).
- **CORS (`src/lib/api/v1/cors.ts`)**: Strict exact-origin allowlist from `API_ALLOWED_ORIGINS` (comma-separated). Wildcard `*` is rejected. Non-browser clients (no `Origin` header) are allowed; disallowed browser origins receive `403 CORS_FORBIDDEN` on preflight and no `Access-Control-Allow-Origin` header.
- **Payload Limits & Response Envelope (`src/lib/api/v1/errors.ts`)**:
  - JSON body reads enforce `256 KB` (`DEFAULT_MAX_JSON_BYTES`) via `readJsonTextWithLimit()`; oversized bodies return `413 PAYLOAD_TOO_LARGE`, malformed JSON returns `400 INVALID_JSON`, and Zod validation failures return `400 VALIDATION_ERROR`.
  - Success: returns the JSON payload object directly (`{ ... }`) with `Cache-Control: no-store, max-age=0` (unless overridden, e.g. public cacheable GETs `/api/v1/events`, `/api/v1/gallery`, `/api/v1/carousel`, `/api/v1/branches`).
  - Error: `{ "error": { "code": "...", "message": "...", "details"?: ... } }` with safe status codes (`400`, `401`, `403`, `404`, `409`, `413`, `429`, `500`, `502`).
- **Standard Headers**:
  - `Authorization: Bearer <accessToken>`
  - `Content-Type: application/json` (or `multipart/form-data` for `/api/v1/upload`)
  - `X-Device-Name`, `X-Client-Platform` (optional device metadata on login/refresh; also parsed from JSON body `deviceName` / `platform`)
  - `X-Realtime-Token` (allowed in CORS for SSE stream subscriptions)

### 6.2 Complete `/api/v1/*` Endpoint Table (100 Routes)

#### A. Auth & Sessions (12 routes)

| Method(s) | Endpoint | Auth | Rate Limit / Rules | Purpose |
|---|---|---|---|---|
| `POST`, `OPTIONS` | `/api/v1/auth/register` | Public | IP + email rate-limited; forces `role: "USER"` | Register user & send email verification OTP |
| `POST`, `OPTIONS` | `/api/v1/auth/verify-email` | Public | IP + email rate-limited; anti-enumeration `400 VERIFICATION_FAILED` | Verify email OTP (`6`-digit HMAC hash) |
| `POST`, `OPTIONS` | `/api/v1/auth/resend-otp` | Public | IP + email rate-limited; neutral response | Resend email verification OTP |
| `POST`, `OPTIONS` | `/api/v1/auth/login` | Public | `auth_login:<email>` (`5/15m`) + `api_login_ip:<ip>` (`25/15m`); checks password before unverified status; temp-password login issues `password_change_only` token with `refreshToken: null` | Email/password login → returns `{ tokenType, accessToken, accessTokenExpiresIn, accessTokenExpiresAt, refreshToken, refreshTokenExpiresAt, sessionId, user, mustChangePassword, requiresPasswordChange }` |
| `POST`, `OPTIONS` | `/api/v1/auth/google` | Public | `api_google_ip:<ip>` (`20/15m`); `email_verified === true` via Google JWKS | Exchange Google ID token (`AUTH_GOOGLE_ID` / `GOOGLE_ANDROID_CLIENT_ID` / `GOOGLE_IOS_CLIENT_ID` / `AUTH_GOOGLE_MOBILE_IDS`) for API tokens |
| `POST`, `OPTIONS` | `/api/v1/auth/refresh` | Public (Refresh Token) | `api_refresh_ip:<ip>` (`60/15m`); atomic rotation + reuse revocation; blocks `mustChangePassword` | Rotate refresh token & return new access + refresh tokens |
| `POST`, `OPTIONS` | `/api/v1/auth/forgot-password` | Public | `auth_pwd_reset:<email>` (`3/15m`); neutral response | Email a temporary password (`mustChangePassword: true` on next login) |
| `POST`, `OPTIONS` | `/api/v1/auth/logout` | Bearer (`allowMustChangePassword`) or Refresh Token | — | Revoke current `ApiSession` |
| `POST`, `OPTIONS` | `/api/v1/auth/logout-all` | Bearer (`allowMustChangePassword`) | Increments `sessionVersion` | Revoke all `ApiSession` + `ApiRefreshToken` rows for user |
| `POST`, `OPTIONS` | `/api/v1/auth/change-password` | Bearer (`allowMustChangePassword`) | Increments `sessionVersion` | Change password & revoke all active sessions |
| `GET`, `OPTIONS` | `/api/v1/auth/sessions` | Bearer | — | List active/recent `ApiSession` devices |
| `DELETE`, `OPTIONS` | `/api/v1/auth/sessions/[id]` | Bearer (owner) | — | Revoke a specific device session |

#### B. Users, Profile & Uploads (8 routes)

| Method(s) | Endpoint | Auth / Permission | Purpose |
|---|---|---|---|
| `GET`, `PATCH`, `DELETE`, `OPTIONS` | `/api/v1/users/me` | Bearer | Get self DTO, update profile fields, or delete own account |
| `POST`, `OPTIONS` | `/api/v1/users/me/onboarding` | Bearer | Complete onboarding (`city`, `age`, optional `name`, `termsAccepted`, `locale`) |
| `PATCH`, `OPTIONS` | `/api/v1/users/me/preferences` | Bearer | Update `theme`, `locale`, `reduceMotion`, & `coverImage` (requires valid `uploadProof` for custom cover) |
| `PATCH`, `OPTIONS` | `/api/v1/users/me/privacy` | Bearer | Update `friendRequestPolicy`, `showOnlineStatus`, & `showFriendCount` |
| `PATCH`, `OPTIONS` | `/api/v1/users/me/avatar` | Bearer | Update avatar (`imageUrl`, `uploadProof`) from `/api/v1/upload` |
| `GET`, `OPTIONS` | `/api/v1/users/search` | Bearer + chat enabled + onboarding + not banned | Search visible users (`?q=...`, min 3 chars) |
| `GET`, `OPTIONS` | `/api/v1/users/[id]` | Bearer (or optional viewer) | Public profile DTO respecting `profileVisibility` |
| `POST`, `OPTIONS` | `/api/v1/upload` | Bearer | Upload validated image (`multipart/form-data`); returns `{ url, publicId, uploadProof }` |

#### C. Events & Bookings (8 routes)

| Method(s) | Endpoint | Auth / Permission | Purpose |
|---|---|---|---|
| `GET`, `POST`, `OPTIONS` | `/api/v1/events` | `GET`: Public; `POST`: `events:create` | List public events or create event |
| `GET`, `PATCH`, `DELETE`, `OPTIONS` | `/api/v1/events/[id]` | `GET`: Public; `PATCH`: `events:update`; `DELETE`: `events:delete` | Get event by id/slug, update, or delete |
| `POST`, `OPTIONS` | `/api/v1/events/[id]/toggle` | `events:update` | Toggle `isNew` or `bookingOpen` on event |
| `GET`, `POST`, `OPTIONS` | `/api/v1/bookings` | `GET`: Bearer (`?scope=admin` requires `bookings:view`); `POST`: Bearer + onboarding | List own/admin bookings or create booking (`FOR UPDATE` capacity + waitlist) |
| `GET`, `DELETE`, `OPTIONS` | `/api/v1/bookings/[id]` | Owner or `bookings:view` / `bookings:manage` | Inspect or cancel/delete booking (auto-promotes next waitlisted booking) |
| `POST`, `OPTIONS` | `/api/v1/bookings/[id]/approve` | `bookings:manage` | Approve pending/waitlisted booking |
| `POST`, `OPTIONS` | `/api/v1/bookings/[id]/reject` | `bookings:manage` | Reject booking & promote waitlist if seat freed |
| `POST`, `OPTIONS` | `/api/v1/bookings/[id]/promote` | `bookings:manage` | Manually promote waitlisted booking |

#### D. Public Content, Notifications & Admin (35 routes)

| Method(s) | Endpoint | Auth / Permission | Purpose |
|---|---|---|---|
| `POST`, `OPTIONS` | `/api/v1/contacts` | Public (rate-limited `5/600s`) | Submit contact form message |
| `GET`, `OPTIONS` | `/api/v1/gallery` | Public (`120/60s` IP limit) | Paginated public gallery photos (`?skip=&take=`) |
| `GET`, `OPTIONS` | `/api/v1/gallery/photos` | Public (`120/60s` IP limit) | Cursor-paginated public gallery photos newest-first (`?cursor=&limit=`) |
| `GET`, `OPTIONS` | `/api/v1/gallery/albums` | Public (`120/60s` IP limit) | List published albums with cover & photo count (drafts hidden) |
| `GET`, `OPTIONS` | `/api/v1/gallery/albums/[slug]` | Public (`120/60s` IP limit) | Published album details + cursor-paginated photos ordered by position |
| `GET`, `OPTIONS` | `/api/v1/carousel` | Public | Active carousel slides (`listCarouselPostsService(true)`) |
| `GET`, `OPTIONS` | `/api/v1/branches` | Public | Active branches |
| `GET`, `OPTIONS` | `/api/v1/search` | Public | Multilingual Arabic/English public site search (`?q=&category=&limit=`) |
| `GET`, `OPTIONS` | `/api/v1/geo/morocco` | Public | Moroccan regions, provinces, and cities dataset |
| `GET`, `OPTIONS` | `/api/v1/themes` | Public | Active theme definitions |
| `GET`, `PATCH`, `OPTIONS` | `/api/v1/notifications` | Bearer | List notifications / mark all read |
| `GET`, `OPTIONS` | `/api/v1/notifications/summary` | Bearer | Unread notification count |
| `PATCH`, `DELETE`, `OPTIONS` | `/api/v1/notifications/[id]` | Bearer (owner) | Mark notification read or delete |
| `POST`, `OPTIONS` | `/api/v1/notifications/[id]/respond` | Bearer + chat terms | Accept or decline friend request notification |
| `POST`, `DELETE`, `OPTIONS` | `/api/v1/notifications/push-tokens` | Bearer | Register or unregister Expo push device token (`PushDevice`) |
| `GET`, `OPTIONS` | `/api/v1/dashboard/stats` | `dashboard:stats` (`ADMIN` only) | Admin dashboard metrics + minimal recent bookings (`{ stats, recentBookings }`) |
| `GET`, `OPTIONS` | `/api/v1/admin/users` | `users:view` (`ADMIN`) | Paginated user list + role counts |
| `GET`, `DELETE`, `OPTIONS` | `/api/v1/admin/users/[id]` | `users:view` / `users:delete` (`ADMIN`) | Inspect user detail or delete/anonymize user |
| `PATCH`, `OPTIONS` | `/api/v1/admin/users/[id]/role` | `users:manage_roles` (`ADMIN`) | Change user role (revokes `ApiSession` + `PushDevice`s) |
| `GET`, `OPTIONS` | `/api/v1/admin/users/[id]/activity` | `audit:view` (`ADMIN`) | Cursor-paginated user audit activity logs |
| `GET`, `OPTIONS` | `/api/v1/admin/logs` | `audit:view` (`ADMIN`) | Cursor-paginated platform audit logs (`query`, `action`, `from`, `to`) |
| `GET`, `OPTIONS` | `/api/v1/admin/contacts` | `contacts:view` | List contact messages |
| `DELETE`, `OPTIONS` | `/api/v1/admin/contacts/[id]` | `contacts:manage` | Delete contact message |
| `GET`, `OPTIONS` | `/api/v1/admin/bookings/export` | `bookings:export` (`ADMIN`) | Export formula-safe CSV of bookings (`?eventId=&status=`) |
| `POST`, `OPTIONS` | `/api/v1/admin/translate` | `gallery:manage` | Rate-limited AR/EN translation helper |
| `GET`, `POST`, `OPTIONS` | `/api/v1/admin/branches` | `branches:manage` | List or idempotently create branch |
| `GET`, `PATCH`, `DELETE`, `OPTIONS` | `/api/v1/admin/branches/[id]` | `branches:manage` | Inspect, update/toggle, or delete branch |
| `POST`, `OPTIONS` | `/api/v1/admin/branches/suggest-region` | `branches:manage` | Infer Moroccan region from coordinates |
| `GET`, `POST`, `OPTIONS` | `/api/v1/admin/gallery/photos` | `gallery:manage` | List or upload/create gallery photo |
| `PATCH`, `DELETE`, `OPTIONS` | `/api/v1/admin/gallery/photos/[id]` | `ADMIN` only | Update or delete gallery photo (cleans Cloudinary) |
| `GET`, `POST`, `OPTIONS` | `/api/v1/admin/gallery/albums` | `albums:manage` | List admin albums (incl. drafts) or create album |
| `GET`, `PATCH`, `DELETE`, `OPTIONS` | `/api/v1/admin/gallery/albums/[id]` | `albums:manage` | Inspect, update, or delete album |
| `PUT`, `OPTIONS` | `/api/v1/admin/gallery/albums/[id]/photos` | `albums:manage` | Replace/reorder album photo IDs |
| `GET`, `POST`, `OPTIONS` | `/api/v1/admin/carousel` | `carousel:manage` | List or create carousel slide |
| `PATCH`, `DELETE`, `OPTIONS` | `/api/v1/admin/carousel/[id]` | `carousel:manage` | Update/toggle or delete carousel slide |
| `POST`, `OPTIONS` | `/api/v1/admin/carousel/reorder` | `carousel:manage` | Reorder carousel slides by ordered IDs |

#### E. Chat, Rooms, Attachments, Realtime & Moderation (36 routes)

| Method(s) | Endpoint | Auth / Permission | Purpose |
|---|---|---|---|
| `POST`, `OPTIONS` | `/api/v1/chat/terms` | Bearer (not chat-banned) | Accept chat terms |
| `GET`, `OPTIONS` | `/api/v1/chat/unread` | Bearer + chat terms | Unread counts & `mutedConversationIds` |
| `GET`, `POST`, `OPTIONS` | `/api/v1/chat/friends` | Bearer + chat terms | Friends dashboard & send/accept/decline/cancel/unfriend/block/unblock |
| `GET`, `OPTIONS` | `/api/v1/chat/conversations` | Bearer + chat terms | List conversations (includes `keyEpoch`, `memberStates`) |
| `POST`, `OPTIONS` | `/api/v1/chat/conversations/dm` | Bearer + chat terms | Open/create DM conversation |
| `GET`, `OPTIONS` | `/api/v1/chat/conversations/[id]/key` | Bearer + member | Export HKDF-derived conversation key material (`keyVersion`, `keyEpoch`, `keys`) |
| `POST`, `OPTIONS` | `/api/v1/chat/conversations/[id]/delivered` | Bearer + member | Record monotonic delivery ack (`lastDeliveredAt`) & publish `delivered` event |
| `POST`, `OPTIONS` | `/api/v1/chat/conversations/[id]/read` | Bearer + member | Mark conversation read |
| `PATCH`, `OPTIONS` | `/api/v1/chat/conversations/[id]/mute` | Bearer + member | Mute/unmute conversation |
| `GET`, `POST`, `OPTIONS` | `/api/v1/chat/messages` | Bearer + member | List messages (`?wire=1` for client E2EE ciphertext) or send encrypted message (with optional `attachmentIds`) |
| `GET`, `PATCH`, `DELETE`, `OPTIONS` | `/api/v1/chat/messages/[id]` | Bearer + member/author | Get, edit, or delete message |
| `POST`, `OPTIONS` | `/api/v1/chat/attachments` | Bearer + member | Upload & sanitize DM/room image attachment (`<=4MB`, EXIF-stripped WebP -> authenticated Cloudinary) |
| `GET`, `OPTIONS` | `/api/v1/chat/attachments/[id]/url` | Bearer + member | Issue 10-minute signed Cloudinary URL (`?variant=thumb\|full`) |
| `POST`, `OPTIONS` | `/api/v1/chat/reports` | Bearer + chat terms | Report chat message |
| `POST`, `OPTIONS` | `/api/v1/chat/rooms` | Bearer + chat terms | Create group chat room |
| `GET`, `PATCH`, `DELETE`, `OPTIONS` | `/api/v1/chat/rooms/[id]` | Bearer + member/owner | Room details, update settings, delete room |
| `POST`, `OPTIONS` | `/api/v1/chat/rooms/[id]/leave` | Bearer + member | Leave room |
| `POST`, `OPTIONS` | `/api/v1/chat/rooms/[id]/transfer` | Bearer + room owner | Transfer room ownership |
| `DELETE`, `OPTIONS` | `/api/v1/chat/rooms/[id]/members/[memberId]` | Bearer + room owner | Remove room member |
| `POST`, `OPTIONS` | `/api/v1/chat/rooms/[id]/invites` | Bearer + member | Create message or link room invite |
| `DELETE`, `OPTIONS` | `/api/v1/chat/invites/item/[inviteId]` | Bearer + inviter/owner | Revoke room invite |
| `POST`, `OPTIONS` | `/api/v1/chat/invites/message/[inviteId]/respond` | Bearer + invitee | Accept/decline direct message invite |
| `GET`, `OPTIONS` | `/api/v1/chat/invites/link/[token]` | Bearer | Inspect link invite |
| `POST`, `OPTIONS` | `/api/v1/chat/invites/link/[token]/respond` | Bearer + chat terms | Accept/decline link invite |
| `GET`, `OPTIONS` | `/api/v1/chat/realtime/token` | Bearer | Issue realtime SSE/Ably subscription token |
| `GET`, `OPTIONS` | `/api/v1/chat/realtime/stream` | Bearer or `X-Realtime-Token` / `?token=` | SSE realtime stream |
| `POST`, `OPTIONS` | `/api/v1/chat/realtime/typing` | Bearer + member | Broadcast typing event |
| `GET`, `POST`, `OPTIONS` | `/api/v1/chat/realtime/presence` | Bearer | Query online users / update presence |
| `GET`, `OPTIONS` | `/api/v1/chat/realtime/backfill` | Bearer + member | Fetch messages missed after cursor |
| `GET`, `OPTIONS` | `/api/v1/admin/moderation` | `chat:moderate` | List moderation reports, active timeouts, bans, settings |
| `PATCH`, `OPTIONS` | `/api/v1/admin/moderation/settings` | `chat:moderate` | Enable/disable global chat |
| `PATCH`, `OPTIONS` | `/api/v1/admin/moderation/reports/[id]` | `chat:moderate` | Resolve/dismiss report |
| `DELETE`, `OPTIONS` | `/api/v1/admin/moderation/messages/[id]` | `chat:moderate` | Moderate-delete public message |
| `DELETE`, `OPTIONS` | `/api/v1/admin/moderation/attachments/[id]` | `chat:moderate` | Moderate-delete chat attachment & purge Cloudinary assets |
| `POST`, `OPTIONS` | `/api/v1/admin/moderation/users/[id]/ban` | `chat:moderate` | Ban/unban user from chat |
| `POST`, `OPTIONS` | `/api/v1/admin/moderation/users/[id]/timeout` | `chat:moderate` | Timeout user from public chat |

---

## 7. External Client Integration Examples (`cURL`)

```bash
BASE_URL="http://localhost:3000"

# 1. Login and capture accessToken + refreshToken
LOGIN_JSON=$(curl -sS -X POST "$BASE_URL/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -H "X-Device-Name: IhyaaMobile" \
  -H "X-Client-Platform: android" \
  -d '{"email":"member@example.test","password":"YourStrongPassword123!"}')

ACCESS_TOKEN=$(echo "$LOGIN_JSON" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.accessToken)")
REFRESH_TOKEN=$(echo "$LOGIN_JSON" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.refreshToken)")

# 2. Fetch current user profile
curl -sS "$BASE_URL/api/v1/users/me" \
  -H "Authorization: Bearer $ACCESS_TOKEN"

# 3. List public events and create a booking
curl -sS "$BASE_URL/api/v1/events"

curl -sS -X POST "$BASE_URL/api/v1/bookings" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"eventId":"majlis-ihyaa","motive":"Community learning","locale":"ar"}'

# 4. Rotate refresh token (never reuse the old refreshToken!)
curl -sS -X POST "$BASE_URL/api/v1/auth/refresh" \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$REFRESH_TOKEN\"}"

# 5. Logout current device session
curl -sS -X POST "$BASE_URL/api/v1/auth/logout" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$REFRESH_TOKEN\"}"

# 6. Temporary password recovery flow (when requiresPasswordChange=true, refreshToken is null)
TEMP_ACCESS_TOKEN=$(curl -sS -X POST "$BASE_URL/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"member@example.test","password":"TempPasswordFromEmail!"}' \
  | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.accessToken)")

curl -sS -X POST "$BASE_URL/api/v1/auth/change-password" \
  -H "Authorization: Bearer $TEMP_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"TempPasswordFromEmail!","newPassword":"NewStrongPassword123!"}'
```

### Environment Variables for `/api/v1/*`

| Variable | Required | Purpose |
|---|---|---|
| `API_TOKEN_SECRET` | Yes (prod/API) | Signing secret (`>= 32` chars) for HS256 `/api/v1/*` JWTs |
| `OTP_SECRET` | Yes | HMAC-SHA256 secret (`>= 16` chars) for email verification OTPs (fail-closed) |
| `API_ALLOWED_ORIGINS` | Yes (browser SPAs) | Comma-separated exact origins allowed for CORS (e.g. `https://app.ihyaa.ma,http://localhost:5173`) |
| `TRUST_PROXY_HEADERS` | Behind reverse proxy | Set `"true"` only behind trusted reverse proxy (`VERCEL=1` auto-enables); optional `TRUSTED_PROXY_IPS` |
| `AUTH_GOOGLE_ID` | If Google OAuth used | Web OAuth client ID accepted by `/api/v1/auth/google` |
| `AUTH_GOOGLE_MOBILE_IDS` | Optional | Comma-separated iOS/Android Google OAuth client IDs accepted by `/api/v1/auth/google` |
| `EXPO_ACCESS_TOKEN` | Optional | Expo Push API bearer token (high throughput / enhanced push security) |
| `CHAT_ATTACHMENTS_ENABLED` | Optional (default `true`) | Global kill-switch (`"false"` disables `/api/{v1/,}chat/attachments*`) |
| `CHAT_PUBLIC_ATTACHMENTS` | Optional (default `false`) | Set `"true"` to allow attachments in `PUBLIC` chat (DMs/rooms only by default) |

---

## 8. Master Route Inventory

| Method | Path | Type | Authentication | Permission | Purpose |
|---|---|---|---|---|---|
| `GET` | `/` | Page | Public | None | Landing page |
| `GET` | `/events` | Page | Public | None | Events listing |
| `GET` | `/events/[slug]/book` | Page | Public (action gated) | Authenticated + onboarded to submit | Slug booking page |
| `GET` | `/events/majlis-ihyaa/book` | Page | Public (action gated) | Authenticated + onboarded to submit | Featured event booking page |
| `GET` | `/book` | Page | Public (action gated) | Authenticated + onboarded to submit | Default event booking page |
| `GET` | `/gallery` | Page | Public | None | Phone-style date-grouped gallery & albums |
| `GET` | `/gallery/albums/[slug]` | Page | Public (staff for drafts) | `albums:manage` for drafts | Album detail photo grid |
| `GET` | `/privacy` | Page | Public | None | Privacy policy |
| `GET` | `/terms` | Page | Public | None | Terms of service |
| `GET` | `/403` | Page | Public | None | Forbidden error page |
| `GET` | `/login` | Page | Guest-only | Redirects if signed in | Sign in |
| `GET` | `/signup` | Page | Guest-only | Redirects if signed in | Sign up (`USER`) |
| `GET` | `/verify-email` | Page | Public | None | Email OTP verification |
| `GET` | `/forgot-password` | Page | Guest-only | Redirects if signed in | Password reset request |
| `GET` | `/onboarding` | Page | Session | Authenticated | Complete onboarding |
| `GET` | `/profile` | Page | Session + onboarded | Authenticated | User profile & bookings |
| `GET` | `/settings` | Page | Session + onboarded | Authenticated | Theme, cover, privacy, account delete |
| `GET` | `/change-password` | Page | Session | Authenticated (allows `mustChangePassword`) | Password update |
| `GET` | `/notifications` | Page | Session + onboarded | Authenticated | Notifications inbox |
| `GET` | `/u/[id]` | Page | Session + onboarded | Authenticated | Member profile |
| `GET` | `/chat` | Page | Session + onboarded | Authenticated | Public chat workspace (redirects `?conversation=` DMs/rooms) |
| `GET` | `/chat/invite/[token]` | Page | Session + onboarded | Authenticated | Room invite landing |
| `GET` | `/messages` | Page | Session + onboarded | Authenticated | Private messages (`?tab=friends|rooms&conversation=<id>`) |
| `GET` | `/admin` | Page | Session + onboarded | `ADMIN` or `MODERATOR` (`ADMIN` sees `dashboard:stats`) | Admin overview |
| `GET` | `/admin/bookings` | Page | Session + onboarded | `bookings:view` / `bookings:manage` | Bookings management |
| `GET` | `/admin/events` | Page | Session + onboarded | `events:create` / `events:update` | Events management |
| `GET` | `/admin/gallery` | Page | Session + onboarded | `gallery:manage` / `albums:manage` | Gallery photos & albums management |
| `GET` | `/admin/carousel` | Page | Session + onboarded | `carousel:manage` | Carousel management |
| `GET` | `/admin/contacts` | Page | Session + onboarded | `contacts:view` | Contact messages |
| `GET` | `/admin/branches` | Page | Session + onboarded | `branches:manage` | Branches management |
| `GET` | `/admin/moderation` | Page | Session + onboarded | `chat:moderate` | Chat moderation |
| `GET` | `/admin/users` | Page | Session + onboarded | `users:view` (`ADMIN`) | User & role administration |
| `GET` | `/admin/logs` | Page | Session + onboarded | `audit:view` (`ADMIN`) | Activity & security logs |
| `GET` | `/.well-known/assetlinks.json` | Well-Known | Public | None | Android App Links |
| `GET` | `/.well-known/apple-app-site-association` | Well-Known | Public | None | iOS Universal Links |
| `GET/POST` | `/api/auth/[...nextauth]` | Internal API | NextAuth | Public / Session | Web OAuth, credentials, session |
| `GET` | `/api/themes` | Internal API | Public | None | Active themes metadata |
| `POST` | `/api/upload` | Internal API | Session + CSRF | Authenticated (`!mustChangePassword`) | Image upload + HMAC proof |
| `GET/PATCH` | `/api/user/preferences` | Internal API | Session + CSRF | Authenticated (`!mustChangePassword`) | Theme, locale, cover preferences |
| `PATCH` | `/api/user/privacy` | Internal API | Session + CSRF | Authenticated (`!mustChangePassword`) | Friend/presence privacy |
| `GET/PATCH` | `/api/notifications` | Internal API | Session + CSRF | Authenticated (`!mustChangePassword`) | List / mark notifications read |
| `GET` | `/api/notifications/summary` | Internal API | Session | Authenticated (`!mustChangePassword`) | Unread notifications count |
| `GET/PATCH` | `/api/notifications/[id]` | Internal API | Session + CSRF | Owner (`!mustChangePassword`) | Single notification read |
| `POST` | `/api/chat/attachments` | Internal API | Session + CSRF | Authenticated + chat terms | Upload DM/room chat image attachment |
| `GET` | `/api/chat/attachments/[id]/url` | Internal API | Session | Conversation member + chat terms | Issue 10m signed attachment URL |
| `POST` | `/api/chat/terms` | Internal API | Session + CSRF | Authenticated (`!mustChangePassword`, not banned) | Accept chat terms |
| `GET` | `/api/chat/unread` | Internal API | Session | Authenticated + chat terms | Unread chat/friend counts |
| `GET/POST` | `/api/chat/friends` | Internal API | Session + CSRF | Authenticated + chat terms | Friends & blocks |
| `GET` | `/api/chat/users/search` | Internal API | Session | Authenticated + chat terms | Search chat users |
| `GET` | `/api/chat/conversations` | Internal API | Session | Authenticated + chat terms | List conversations |
| `POST` | `/api/chat/conversations/dm` | Internal API | Session + CSRF | Authenticated + chat terms | Create/open DM |
| `GET` | `/api/chat/conversations/[id]/key` | Internal API | Session | Conversation member + chat terms | Export HKDF key material |
| `POST` | `/api/chat/conversations/[id]/delivered` | Internal API | Session + CSRF | Conversation member + chat terms | Record delivery ack |
| `POST` | `/api/chat/conversations/[id]/read` | Internal API | Session + CSRF | Conversation member + chat terms | Mark read |
| `PATCH` | `/api/chat/conversations/[id]/mute` | Internal API | Session + CSRF | Conversation member + chat terms | Mute/unmute |
| `GET/POST` | `/api/chat/messages` | Internal API | Session + CSRF | Conversation member + chat terms | Read/send messages |
| `GET/PATCH/DELETE` | `/api/chat/messages/[id]` | Internal API | Session + CSRF | Member / author + chat terms | Read/edit/delete message |
| `POST` | `/api/chat/reports` | Internal API | Session + CSRF | Authenticated + chat terms | Report message |
| `POST` | `/api/chat/rooms` | Internal API | Session + CSRF | Authenticated + chat terms | Create room |
| `GET/PATCH/DELETE` | `/api/chat/rooms/[id]` | Internal API | Session + CSRF | Member / room owner | Room details/settings/delete |
| `POST` | `/api/chat/rooms/[id]/leave` | Internal API | Session + CSRF | Room member | Leave room |
| `POST` | `/api/chat/rooms/[id]/transfer` | Internal API | Session + CSRF | Room owner | Transfer room ownership |
| `DELETE` | `/api/chat/rooms/[id]/members/[memberId]` | Internal API | Session + CSRF | Room owner | Kick room member |
| `POST` | `/api/chat/rooms/[id]/invites` | Internal API | Session + CSRF | Room member | Create room invite |
| `DELETE` | `/api/chat/invites/item/[inviteId]` | Internal API | Session + CSRF | Inviter / room owner | Revoke invite |
| `POST` | `/api/chat/invites/message/[inviteId]/respond` | Internal API | Session + CSRF | Invitee + chat terms | Respond to DM invite |
| `GET` | `/api/chat/invites/link/[token]` | Internal API | Session | Authenticated + chat terms | Inspect link invite |
| `POST` | `/api/chat/invites/link/[token]/respond` | Internal API | Session + CSRF | Authenticated + chat terms | Respond to link invite |
| `GET` | `/api/chat/realtime/token` | Internal API | Session | Authenticated (`!mustChangePassword`) | Issue SSE/Ably token |
| `GET` | `/api/chat/realtime/stream` | Internal API | Realtime token | Verified subscription token | SSE stream |
| `POST` | `/api/chat/realtime/typing` | Internal API | Session + CSRF | Conversation member | Typing indicator |
| `GET/POST` | `/api/chat/realtime/presence` | Internal API | Session + CSRF | Authenticated (`!mustChangePassword`) | Online presence |
| `GET` | `/api/chat/realtime/backfill` | Internal API | Session | Conversation member | Message backfill |
| `GET` | `/api/admin/moderation` | Internal API | Session | `chat:moderate` (`!mustChangePassword`) | Moderation overview |
| `PATCH` | `/api/admin/moderation/settings` | Internal API | Session + CSRF | `chat:moderate` (`!mustChangePassword`) | Toggle global chat |
| `PATCH` | `/api/admin/moderation/reports/[id]` | Internal API | Session + CSRF | `chat:moderate` (`!mustChangePassword`) | Resolve/dismiss report |
| `DELETE` | `/api/admin/moderation/messages/[id]` | Internal API | Session + CSRF | `chat:moderate` (`!mustChangePassword`) | Moderate-delete message |
| `DELETE` | `/api/admin/moderation/attachments/[id]` | Internal API | Session + CSRF | `chat:moderate` (`!mustChangePassword`) | Moderate-delete chat attachment |
| `POST` | `/api/admin/moderation/users/[id]/ban` | Internal API | Session + CSRF | `chat:moderate` (`!mustChangePassword`) | Ban/unban chat user |
| `POST` | `/api/admin/moderation/users/[id]/timeout` | Internal API | Session + CSRF | `chat:moderate` (`!mustChangePassword`) | Timeout chat user |
| `POST` | `/api/v1/auth/register` | REST v1 | Public | None (rate-limited) | Register `USER` + send OTP |
| `POST` | `/api/v1/auth/verify-email` | REST v1 | Public | None (rate-limited) | Verify email OTP |
| `POST` | `/api/v1/auth/resend-otp` | REST v1 | Public | None (rate-limited) | Resend verification OTP |
| `POST` | `/api/v1/auth/login` | REST v1 | Public | Verified email (`password_change_only` if temp) | Issue JWT + refresh token |
| `POST` | `/api/v1/auth/google` | REST v1 | Public (Google ID token) | Verified email | Exchange Google token |
| `POST` | `/api/v1/auth/refresh` | REST v1 | Refresh Token | `!mustChangePassword` | Rotate refresh token |
| `POST` | `/api/v1/auth/forgot-password` | REST v1 | Public | None (rate-limited) | Email temporary password |
| `POST` | `/api/v1/auth/logout` | REST v1 | Bearer (`allowMustChangePassword`) or Refresh | Token owner | Revoke current session |
| `POST` | `/api/v1/auth/logout-all` | REST v1 | Bearer (`allowMustChangePassword`) | Authenticated | Revoke all sessions |
| `POST` | `/api/v1/auth/change-password` | REST v1 | Bearer (`allowMustChangePassword`) | Authenticated | Change password + revoke sessions |
| `GET` | `/api/v1/auth/sessions` | REST v1 | Bearer (`full`) | Authenticated | List sessions |
| `DELETE` | `/api/v1/auth/sessions/[id]` | REST v1 | Bearer (`full`) | Session owner | Revoke specific session |
| `GET/PATCH/DELETE` | `/api/v1/users/me` | REST v1 | Bearer (`full`) | Self | Get/update/delete self |
| `POST` | `/api/v1/users/me/onboarding` | REST v1 | Bearer (`full`) | Self | Complete onboarding |
| `PATCH` | `/api/v1/users/me/preferences` | REST v1 | Bearer (`full`) | Self | Update preferences/cover |
| `PATCH` | `/api/v1/users/me/privacy` | REST v1 | Bearer (`full`) | Self | Update privacy settings |
| `PATCH` | `/api/v1/users/me/avatar` | REST v1 | Bearer (`full`) | Self | Update avatar |
| `GET` | `/api/v1/users/search` | REST v1 | Bearer (`full`) | Onboarded + chat enabled + not banned | Search users |
| `GET` | `/api/v1/users/[id]` | REST v1 | Public / Optional Bearer | Public profile rules | View user profile |
| `POST` | `/api/v1/upload` | REST v1 | Bearer (`full`) | Authenticated (`20/3600s`) | Upload image + HMAC proof |
| `GET/POST` | `/api/v1/events` | REST v1 | `GET`: Public; `POST`: Bearer (`full`) | `POST`: `events:create` | List/create events |
| `GET/PATCH/DELETE` | `/api/v1/events/[id]` | REST v1 | `GET`: Public; `PATCH/DELETE`: Bearer (`full`) | `events:update` / `events:delete` | Get/update/delete event |
| `POST` | `/api/v1/events/[id]/toggle` | REST v1 | Bearer (`full`) | `events:update` | Toggle `isNew` / `bookingOpen` |
| `GET/POST` | `/api/v1/bookings` | REST v1 | Bearer (`full`) | Self (`?scope=admin`: `bookings:view`; `POST`: onboarded) | List/create bookings |
| `GET/DELETE` | `/api/v1/bookings/[id]` | REST v1 | Bearer (`full`) | Owner or `bookings:view` / `bookings:manage` | Inspect/cancel booking |
| `POST` | `/api/v1/bookings/[id]/approve` | REST v1 | Bearer (`full`) | `bookings:manage` | Approve booking |
| `POST` | `/api/v1/bookings/[id]/reject` | REST v1 | Bearer (`full`) | `bookings:manage` | Reject booking |
| `POST` | `/api/v1/bookings/[id]/promote` | REST v1 | Bearer (`full`) | `bookings:manage` | Promote waitlisted booking |
| `POST` | `/api/v1/contacts` | REST v1 | Public | None (`5/600s` IP limit) | Submit contact message |
| `GET` | `/api/v1/gallery` | REST v1 | Public | None | List gallery photos (page-based) |
| `GET` | `/api/v1/gallery/photos` | REST v1 | Public | None | List gallery photos newest-first (cursor) |
| `GET` | `/api/v1/gallery/albums` | REST v1 | Public | None | List published albums |
| `GET` | `/api/v1/gallery/albums/[slug]` | REST v1 | Public | None | Album detail & cursor-paginated photos |
| `GET` | `/api/v1/carousel` | REST v1 | Public | None | List active carousel slides |
| `GET` | `/api/v1/branches` | REST v1 | Public | None | List active branches |
| `GET` | `/api/v1/geo/morocco` | REST v1 | Public | None | Moroccan regions, provinces, and cities |
| `GET` | `/api/v1/themes` | REST v1 | Public | None | Active theme definitions |
| `GET/PATCH` | `/api/v1/notifications` | REST v1 | Bearer (`full`) | Self | List/mark all read |
| `GET` | `/api/v1/notifications/summary` | REST v1 | Bearer (`full`) | Self | Unread count |
| `PATCH/DELETE` | `/api/v1/notifications/[id]` | REST v1 | Bearer (`full`) | Owner | Read/delete notification |
| `POST` | `/api/v1/notifications/[id]/respond` | REST v1 | Bearer (`full`) | Chat enabled + terms | Accept/decline friend request notification |
| `POST/DELETE` | `/api/v1/notifications/push-tokens` | REST v1 | Bearer (`full`) | Self | Register/unregister Expo push device |
| `GET` | `/api/v1/dashboard/stats` | REST v1 | Bearer (`full`) | `dashboard:stats` (`ADMIN` only) | Dashboard metrics + recent bookings |
| `GET` | `/api/v1/admin/users` | REST v1 | Bearer (`full`) | `users:view` (`ADMIN`) | List users |
| `GET/DELETE` | `/api/v1/admin/users/[id]` | REST v1 | Bearer (`full`) | `users:view` / `users:delete` (`ADMIN`) | Inspect or delete/anonymize user |
| `PATCH` | `/api/v1/admin/users/[id]/role` | REST v1 | Bearer (`full`) | `users:manage_roles` (`ADMIN`) | Update user role |
| `GET` | `/api/v1/admin/users/[id]/activity` | REST v1 | Bearer (`full`) | `audit:view` (`ADMIN`) | User audit activity logs |
| `GET` | `/api/v1/admin/logs` | REST v1 | Bearer (`full`) | `audit:view` (`ADMIN`) | Platform audit logs |
| `GET` | `/api/v1/admin/contacts` | REST v1 | Bearer (`full`) | `contacts:view` | List contact messages |
| `DELETE` | `/api/v1/admin/contacts/[id]` | REST v1 | Bearer (`full`) | `contacts:manage` | Delete contact message |
| `GET` | `/api/v1/admin/bookings/export` | REST v1 | Bearer (`full`) | `bookings:export` (`ADMIN`) | Export bookings CSV |
| `POST` | `/api/v1/admin/translate` | REST v1 | Bearer (`full`) | `gallery:manage` | AR/EN translation helper |
| `GET/POST` | `/api/v1/admin/branches` | REST v1 | Bearer (`full`) | `branches:manage` | List/create branches |
| `GET/PATCH/DELETE` | `/api/v1/admin/branches/[id]` | REST v1 | Bearer (`full`) | `branches:manage` | Inspect/update/delete branch |
| `POST` | `/api/v1/admin/branches/suggest-region` | REST v1 | Bearer (`full`) | `branches:manage` | Infer Moroccan region from coordinates |
| `GET/POST` | `/api/v1/admin/gallery/photos` | REST v1 | Bearer (`full`) | `gallery:manage` | List/upload gallery photos |
| `PATCH/DELETE` | `/api/v1/admin/gallery/photos/[id]` | REST v1 | Bearer (`full`) | `ADMIN` only | Update/delete gallery photo |
| `GET/POST` | `/api/v1/admin/gallery/albums` | REST v1 | Bearer (`full`) | `albums:manage` | List/create albums |
| `GET/PATCH/DELETE` | `/api/v1/admin/gallery/albums/[id]` | REST v1 | Bearer (`full`) | `albums:manage` | Inspect/update/delete album |
| `PUT` | `/api/v1/admin/gallery/albums/[id]/photos` | REST v1 | Bearer (`full`) | `albums:manage` | Set album photo IDs & order |
| `GET/POST` | `/api/v1/admin/carousel` | REST v1 | Bearer (`full`) | `carousel:manage` | List/create carousel slides |
| `PATCH/DELETE` | `/api/v1/admin/carousel/[id]` | REST v1 | Bearer (`full`) | `carousel:manage` | Update/delete carousel slide |
| `POST` | `/api/v1/admin/carousel/reorder` | REST v1 | Bearer (`full`) | `carousel:manage` | Reorder carousel slides |
| `POST` | `/api/v1/chat/terms` | REST v1 | Bearer (`full`) | Not chat-banned | Accept chat terms |
| `GET` | `/api/v1/chat/unread` | REST v1 | Bearer (`full`) | Chat enabled + terms | Unread chat/friend counts |
| `GET/POST` | `/api/v1/chat/friends` | REST v1 | Bearer (`full`) | Chat enabled + terms | Friends & blocks |
| `GET` | `/api/v1/chat/conversations` | REST v1 | Bearer (`full`) | Chat enabled + terms | List conversations |
| `POST` | `/api/v1/chat/conversations/dm` | REST v1 | Bearer (`full`) | Chat enabled + terms | Create/open DM |
| `GET` | `/api/v1/chat/conversations/[id]/key` | REST v1 | Bearer (`full`) | Conversation member + terms | Export HKDF key material |
| `POST` | `/api/v1/chat/conversations/[id]/delivered` | REST v1 | Bearer (`full`) | Conversation member + terms | Record delivery ack |
| `POST` | `/api/v1/chat/conversations/[id]/read` | REST v1 | Bearer (`full`) | Conversation member + terms | Mark conversation read |
| `PATCH` | `/api/v1/chat/conversations/[id]/mute` | REST v1 | Bearer (`full`) | Conversation member + terms | Mute/unmute conversation |
| `GET/POST` | `/api/v1/chat/messages` | REST v1 | Bearer (`full`) | Conversation member + terms | Read/send messages |
| `GET/PATCH/DELETE` | `/api/v1/chat/messages/[id]` | REST v1 | Bearer (`full`) | Member / author + terms | Read/edit/delete message |
| `POST` | `/api/v1/chat/attachments` | REST v1 | Bearer (`full`) | Conversation member + terms | Upload DM/room image attachment |
| `GET` | `/api/v1/chat/attachments/[id]/url` | REST v1 | Bearer (`full`) | Conversation member + terms | Issue 10m signed attachment URL |
| `POST` | `/api/v1/chat/reports` | REST v1 | Bearer (`full`) | Chat enabled + terms | Report message |
| `POST` | `/api/v1/chat/rooms` | REST v1 | Bearer (`full`) | Chat enabled + terms | Create room |
| `GET/PATCH/DELETE` | `/api/v1/chat/rooms/[id]` | REST v1 | Bearer (`full`) | Member / room owner | Room details/settings/delete |
| `POST` | `/api/v1/chat/rooms/[id]/leave` | REST v1 | Bearer (`full`) | Room member | Leave room |
| `POST` | `/api/v1/chat/rooms/[id]/transfer` | REST v1 | Bearer (`full`) | Room owner | Transfer room ownership |
| `DELETE` | `/api/v1/chat/rooms/[id]/members/[memberId]` | REST v1 | Bearer (`full`) | Room owner | Remove room member |
| `POST` | `/api/v1/chat/rooms/[id]/invites` | REST v1 | Bearer (`full`) | Room member | Create room invite |
| `DELETE` | `/api/v1/chat/invites/item/[inviteId]` | REST v1 | Bearer (`full`) | Inviter / room owner | Revoke room invite |
| `POST` | `/api/v1/chat/invites/message/[inviteId]/respond` | REST v1 | Bearer (`full`) | Invitee + terms | Respond to DM invite |
| `GET` | `/api/v1/chat/invites/link/[token]` | REST v1 | Bearer (`full`) | Chat enabled + terms | Inspect link invite |
| `POST` | `/api/v1/chat/invites/link/[token]/respond` | REST v1 | Bearer (`full`) | Chat enabled + terms | Respond to link invite |
| `GET` | `/api/v1/chat/realtime/token` | REST v1 | Bearer (`full`) | Authenticated | Issue realtime token |
| `GET` | `/api/v1/chat/realtime/stream` | REST v1 | Bearer (`full`) or `X-Realtime-Token` | Verified subscription | SSE stream |
| `POST` | `/api/v1/chat/realtime/typing` | REST v1 | Bearer (`full`) | Conversation member | Typing indicator |
| `GET/POST` | `/api/v1/chat/realtime/presence` | REST v1 | Bearer (`full`) | Chat enabled | Online presence |
| `GET` | `/api/v1/chat/realtime/backfill` | REST v1 | Bearer (`full`) | Conversation member | Message backfill |
| `GET` | `/api/v1/admin/moderation` | REST v1 | Bearer (`full`) | `chat:moderate` | Moderation dashboard |
| `PATCH` | `/api/v1/admin/moderation/settings` | REST v1 | Bearer (`full`) | `chat:moderate` | Toggle global chat |
| `PATCH` | `/api/v1/admin/moderation/reports/[id]` | REST v1 | Bearer (`full`) | `chat:moderate` | Resolve/dismiss report |
| `DELETE` | `/api/v1/admin/moderation/messages/[id]` | REST v1 | Bearer (`full`) | `chat:moderate` | Moderate-delete message |
| `DELETE` | `/api/v1/admin/moderation/attachments/[id]` | REST v1 | Bearer (`full`) | `chat:moderate` | Moderate-delete chat attachment |
| `POST` | `/api/v1/admin/moderation/users/[id]/ban` | REST v1 | Bearer (`full`) | `chat:moderate` | Ban/unban user |
| `POST` | `/api/v1/admin/moderation/users/[id]/timeout` | REST v1 | Bearer (`full`) | `chat:moderate` | Timeout user |
| `ACTION` | `src/app/actions/*.ts` | Server Action | NextAuth Cookie + CSRF | Per-action (`auth()`, `requirePermission()`, `!mustChangePassword`) | Next.js Client Component mutations/reads (14 files; see Section 5) |
