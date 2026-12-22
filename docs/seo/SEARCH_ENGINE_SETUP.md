# Ihyaa Youth Program — Search Engine Integrations & Vercel Setup Guide

**Canonical Production Origin:** `https://ihyaa.is-cool.dev`  
**Sitemap URL:** `https://ihyaa.is-cool.dev/sitemap.xml`  
**Robots URL:** `https://ihyaa.is-cool.dev/robots.txt`

---

## 1. Required Vercel Production Configuration

### 1.1 Environment Variables (Vercel -> Project `ihya-iacsas` -> Settings -> Environment Variables)

Configure the following in **Production** (and optionally **Preview** only where noted):

| Variable | Target | Value / Format | Purpose |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SITE_URL` | Production | `https://ihyaa.is-cool.dev` | Canonical origin for `metadataBase`, `sitemap.xml`, `robots.txt`, JSON-LD, and IndexNow. |
| `NEXT_PUBLIC_APP_URL` | Production | `https://ihyaa.is-cool.dev` | Consistent auth callback & transactional email origin (`src/lib/email.ts`). |
| `GOOGLE_SITE_VERIFICATION` | Production | Token from Google Search Console HTML-tag method (optional if using DNS TXT) | Emits `<meta name="google-site-verification" content="...">` via Next.js `Metadata.verification`. |
| `BING_SITE_VERIFICATION` | Production | Token from Bing Webmaster Tools (`msvalidate.01`) | Emits `<meta name="msvalidate.01" content="...">`. |
| `YANDEX_VERIFICATION` | Production | Token from Yandex Webmaster (optional) | Emits `<meta name="yandex-verification" content="...">`. |
| `INDEXNOW_API_KEY` | Production | Self-generated 32-char hex/alphanumeric key (e.g. `openssl rand -hex 16`) | Serves `https://ihyaa.is-cool.dev/<KEY>.txt` via `src/middleware.ts` and enables automatic public-URL pings in `src/lib/indexnow.ts`. |

> **Note:** Preview deployments (`VERCEL_ENV === "preview"`) automatically serve `X-Robots-Tag: noindex, nofollow` and a disallow-all `robots.txt`, and `src/lib/seo.ts` / `src/lib/indexnow.ts` never emit or submit preview URLs.

### 1.2 Vercel Domain Canonicalization (Recommended)

Currently, `ihya-iacsas` has both `ihyaa.is-cool.dev` and `ihya-iacsas.vercel.app` attached with `redirect: null`.  
`src/middleware.ts` now issues a `308` permanent redirect from `ihya-iacsas.vercel.app` -> `https://ihyaa.is-cool.dev` for page requests in production, **and** you should also configure the domain redirect directly in Vercel so static routes (`sitemap.xml`, `robots.txt`, images) redirect at the CDN edge too:
1. Open **Vercel Dashboard -> `abdellah-projects` -> `ihya-iacsas` -> Settings -> Domains**.
2. Edit **`ihya-iacsas.vercel.app`** -> set **Redirect to `ihyaa.is-cool.dev`** (308 Permanent).
3. Keep **`ihyaa.is-cool.dev`** with no redirect (primary canonical domain).

---

## 2. Search Engine Account Setup (Manual Actions Required)

> Automated code cannot log into your personal search engine or DNS accounts. Complete these steps once deployed:

### 2.1 Google Search Console
See the full step-by-step guide and checklist in `docs/seo/search-console/SEARCH_CONSOLE_SETUP.md` and `docs/seo/search-console/VERIFICATION_CHECKLIST.md`.

### 2.2 Bing Webmaster Tools (Includes IndexNow)
1. Sign in to [Bing Webmaster Tools](https://www.bing.com/webmasters) with your Microsoft account.
2. Choose **Import from Google Search Console** (fastest once GSC is verified) **OR** add `https://ihyaa.is-cool.dev` manually.
3. If verifying via Meta Tag: copy the `msvalidate.01` token into Vercel env `BING_SITE_VERIFICATION` and redeploy.
4. Under **Sitemaps**, submit: `https://ihyaa.is-cool.dev/sitemap.xml`.
5. For **IndexNow**:
   - Generate a random key (`openssl rand -hex 16`), set `INDEXNOW_API_KEY` in Vercel Production env vars, and redeploy.
   - Verify `https://ihyaa.is-cool.dev/<YOUR_KEY>.txt` returns `200 text/plain` with the exact key.
   - Public-only mutations (`createEvent`, `updateEvent`, `deleteEvent`, `createBranch`, `updateBranch`, `deleteBranch`, `createGalleryPhoto`, and **published** `createAdminAlbum` / `updateAdminAlbum`) automatically notify `https://api.indexnow.org/indexnow` with allowlisted `/`, `/about`, `/activities`, `/activities/[slug]`, `/events`, `/events/[slug]`, `/gallery`, `/gallery/albums/[slug]`, `/branches`, `/branches/[slug]`, `/contact` (plus `/en` alternates). Private, `/search`, chat, auth, admin, booking, and draft URLs are strictly blocked by `src/lib/indexnow.ts`.

### 2.3 Yandex Webmaster (Optional)
1. Add `https://ihyaa.is-cool.dev` in [Yandex Webmaster](https://webmaster.yandex.com/) if targeting broader international audiences.
2. Add the meta verification token to `YANDEX_VERIFICATION` in Vercel Production env vars, redeploy, verify, and submit `https://ihyaa.is-cool.dev/sitemap.xml`.

---

## 3. Ongoing Monitoring Cadence

- **Monthly:** Inspect Google Search Console -> **Pages** (watch for accidental `noindex`, soft 404s, or crawl errors) and **Search results** (filter by Arabic vs English landing pages `/...` vs `/en/...`).
- **After Major Releases / New Public Events:** Spot-check `https://ihyaa.is-cool.dev/sitemap.xml` and run URL Inspection on `/events` and `/en/events`.
- **Rich Results Check:** Periodically validate `/`, `/events`, `/en/events`, `/gallery`, `/en/gallery` in Google's [Rich Results Test](https://search.google.com/test/rich-results) to confirm `Organization`, `WebSite`, `BreadcrumbList`, `Event`, and `ImageGallery` JSON-LD parse cleanly.
