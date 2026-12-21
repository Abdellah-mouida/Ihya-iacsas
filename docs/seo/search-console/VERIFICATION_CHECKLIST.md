# Google Search Console & Launch Verification Checklist

Use this checklist after deploying the `dev` changes to Production (`https://ihyaa.is-cool.dev`).

---

## A. Pre-Submission Deployment Checks (You / Vercel)

- [ ] Merge `dev` into `main` (after reviewing diff and approving commit/push) and confirm Vercel Production deployment succeeds on `https://ihyaa.is-cool.dev`.
- [ ] In **Vercel -> `ihya-iacsas` -> Settings -> Environment Variables (Production)**, set:
  - [ ] `NEXT_PUBLIC_SITE_URL=https://ihyaa.is-cool.dev`
  - [ ] `NEXT_PUBLIC_APP_URL=https://ihyaa.is-cool.dev`
  - [ ] *(Optional)* `INDEXNOW_API_KEY=<32-char hex key>`
  - [ ] *(Optional)* `BING_SITE_VERIFICATION=<token>` / `GOOGLE_SITE_VERIFICATION=<token>` / `YANDEX_VERIFICATION=<token>`
- [ ] In **Vercel -> `ihya-iacsas` -> Settings -> Domains**, set `ihya-iacsas.vercel.app` to **Redirect (308) -> `ihyaa.is-cool.dev`**.
- [ ] Verify live endpoints after deployment:
  - [ ] `https://ihyaa.is-cool.dev/sitemap.xml` returns `200` valid XML with `https://ihyaa.is-cool.dev` URLs and `xhtml:link` alternates.
  - [ ] `https://ihyaa.is-cool.dev/robots.txt` returns `200` with `Sitemap: https://ihyaa.is-cool.dev/sitemap.xml` and private disallows.
  - [ ] `https://ihyaa.is-cool.dev/` renders `lang="ar" dir="rtl"` and canonical `https://ihyaa.is-cool.dev`.
  - [ ] `https://ihyaa.is-cool.dev/en` renders `lang="en" dir="ltr"` and canonical `https://ihyaa.is-cool.dev/en`.
  - [ ] `https://ihya-iacsas.vercel.app/` redirects (`308`) to `https://ihyaa.is-cool.dev/`.

## B. Google Search Console Manual Steps

- [ ] Open [Google Search Console](https://search.google.com/search-console) and add property `ihyaa.is-cool.dev` (Domain property if supported by DNS suffix, otherwise URL-prefix `https://ihyaa.is-cool.dev`).
- [ ] Copy the DNS `TXT` verification string from GSC and add it to your `is-cool.dev` DNS records.
- [ ] Click **Verify** in Google Search Console.
- [ ] Submit sitemap URL: **`https://ihyaa.is-cool.dev/sitemap.xml`** under **Indexing -> Sitemaps**.
- [ ] Run **URL Inspection -> Test Live URL -> Request Indexing** for:
  - [ ] `https://ihyaa.is-cool.dev`
  - [ ] `https://ihyaa.is-cool.dev/en`
  - [ ] `https://ihyaa.is-cool.dev/about`
  - [ ] `https://ihyaa.is-cool.dev/activities`
  - [ ] `https://ihyaa.is-cool.dev/events`
  - [ ] `https://ihyaa.is-cool.dev/en/events`
  - [ ] `https://ihyaa.is-cool.dev/gallery`
  - [ ] `https://ihyaa.is-cool.dev/en/gallery`
  - [ ] `https://ihyaa.is-cool.dev/branches`
  - [ ] `https://ihyaa.is-cool.dev/contact`

## C. Bing Webmaster Tools & Rich Results

- [ ] Sign in to [Bing Webmaster Tools](https://www.bing.com/webmasters) and import from GSC (or verify via `BING_SITE_VERIFICATION`).
- [ ] Submit `https://ihyaa.is-cool.dev/sitemap.xml` in Bing Webmaster Tools.
- [ ] If `INDEXNOW_API_KEY` is configured, verify `https://ihyaa.is-cool.dev/<KEY>.txt` returns `200`.
- [ ] Run [Google Rich Results Test](https://search.google.com/test/rich-results) on `https://ihyaa.is-cool.dev` and `https://ihyaa.is-cool.dev/events`.
- [ ] Check GSC **Indexing -> Pages** after 7–14 days to verify Arabic + English pages are discovered cleanly with zero unintended `noindex` or soft-404 issues.
