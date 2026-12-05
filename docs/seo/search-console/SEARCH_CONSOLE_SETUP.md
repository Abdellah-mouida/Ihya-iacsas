# Google Search Console Setup Guide — Ihyaa Youth Program

**Canonical Production Domain:** `ihyaa.is-cool.dev`  
**Canonical Origin:** `https://ihyaa.is-cool.dev`  
**Sitemap URL to Submit:** `https://ihyaa.is-cool.dev/sitemap.xml`

---

## Step 1: Add the Production Property

1. Open [Google Search Console](https://search.google.com/search-console) and sign in with your Google account.
2. Click **Add property** (top-left property selector).
3. Choose **URL prefix** (`https://ihyaa.is-cool.dev`) **or** **Domain** (`ihyaa.is-cool.dev`):
   - **Recommended:** **Domain** property `ihyaa.is-cool.dev` (covers both `http`/`https` and subdomains). Note: because `is-cool.dev` is a shared public suffix, verify whether Google Search Console lets you add a Domain property for `ihyaa.is-cool.dev` via DNS TXT on your `is-cool.dev` DNS panel; if GSC restricts Domain property on a shared suffix, use **URL prefix** `https://ihyaa.is-cool.dev` instead.
   - **Do NOT add** preview URLs (`*.vercel.app` previews) or the legacy `ihya-iacsas.vercel.app` domain as primary properties.

---

## Step 2: Verify Ownership via DNS TXT (or HTML Meta Tag Fallback)

### Option A — DNS TXT Record (Preferred)
1. In Google Search Console, select **DNS record** (`TXT`) verification.
2. Copy the exact `google-site-verification=...` TXT record string provided by Google Search Console (never guess or reuse placeholder tokens).
3. Log into your DNS provider for `ihyaa.is-cool.dev` (your `is-cool.dev` domain dashboard).
4. Add a new `TXT` record:
   - **Host / Name:** `@` (or `ihyaa.is-cool.dev`, depending on your DNS UI)
   - **Type:** `TXT`
   - **Value:** `<paste exact google-site-verification=... token from GSC>`
   - **TTL:** Automatic or `300`
5. Wait 2–15 minutes for DNS propagation (`dig TXT ihyaa.is-cool.dev`), then click **Verify** in Google Search Console.

### Option B — HTML Meta Tag Fallback (If using URL-prefix & DNS TXT is unavailable)
1. In GSC, choose **HTML tag** verification and copy only the `content` token value.
2. Add `GOOGLE_SITE_VERIFICATION=<token>` in **Vercel -> `ihya-iacsas` -> Settings -> Environment Variables (Production)** and redeploy.
3. Confirm `<meta name="google-site-verification" content="...">` renders in `view-source:https://ihyaa.is-cool.dev`, then click **Verify** in GSC.

---

## Step 3: Submit the Sitemap

1. Once verified, open **Indexing -> Sitemaps** in the left sidebar.
2. Under **Add a new sitemap**, paste:
   ```text
   https://ihyaa.is-cool.dev/sitemap.xml
   ```
   *(If you are inside the `https://ihyaa.is-cool.dev` URL-prefix property, typing `sitemap.xml` resolves to the exact same URL.)*
3. Click **Submit**.
4. Confirm status becomes **Success** and discovered URLs count matches your live public + published-album routes.
   - Note: Submitting a sitemap requests discovery only — it does **not** guarantee immediate indexing by Google.

---

## Step 4: Inspect & Request Indexing for Priority URLs

1. Open **URL Inspection** at the top of Google Search Console.
2. Inspect each URL in `docs/seo/search-console/URL_SUBMISSION_LIST.txt` one by one:
   - Start with `https://ihyaa.is-cool.dev` and `https://ihyaa.is-cool.dev/en`.
   - Then inspect `https://ihyaa.is-cool.dev/events` and `https://ihyaa.is-cool.dev/en/events`.
   - Then `https://ihyaa.is-cool.dev/gallery` and `https://ihyaa.is-cool.dev/en/gallery`.
3. Click **Test Live URL** to confirm:
   - `200 OK` status,
   - Googlebot smartphone screenshot renders properly,
   - User-declared canonical equals Google-selected canonical (`https://ihyaa.is-cool.dev/...`),
   - No `noindex` or blocked CSS/JS resources.
4. Click **Request Indexing** for high-priority pages (daily quota applies in GSC).

---

## Step 5: Monitor International Targeting, Rich Results & Performance

- **Indexing -> Pages:** Check regularly for `Duplicate without user-selected canonical`, `Soft 404`, or unexpected `Excluded by 'noindex' tag`. Confirm `/login`, `/signup`, `/admin`, `/chat`, and `/book` never appear as indexed.
- **Enhancements / Rich Results:** Check **Events** and **Breadcrumbs** (or test `/`, `/events`, `/en/events`, `/gallery`, `/en/gallery` in Google Rich Results Test).
- **Performance -> Search Results:**
  - Filter by **Page** (`/` vs `/en`, `/events` vs `/en/events`) and **Country** (`Morocco` vs international English/Arabic regions) to compare Arabic and English CTR, impressions, and average position.
  - Note: Google Search Console deprecated the old manual "International Targeting" country-override report; Google reads our reciprocal `hreflang="ar"`, `hreflang="en"`, and `hreflang="x-default"` tags automatically from both HTML `<head>` and `sitemap.xml`.
