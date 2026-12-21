# Ihyaa Complete Website SEO Transformation, Information Architecture Restructuring & Search Experience Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform Ihyaa (`https://ihyaa.is-cool.dev`) into a full multilingual (`ar` default RTL, `/en` LTR) SEO-first architecture with dedicated public hubs/detail pages, brand-identifying homepage H1, complete Schema.org JSON-LD, fast Arabic/English internal search, and a 9-part responsive footer crediting `MDX`.

**Architecture:** Preserve Next.js 16 App Router + `/en` middleware rewrite (`src/middleware.ts`), extend `PUBLIC_LOCALIZABLE_PATTERN`, `LOCALIZABLE_PREFIXES`, `sitemap.ts`, `robots.ts`, and `src/lib/indexnow.ts` cleanly, back `/activities`, `/branches`, `/events`, `/about`, `/contact`, and `/search` with real verified content and Prisma data (no fabricated claims, no thin pages, zero external search SaaS).

**Tech Stack:** Next.js 16.4.6 (App Router), React 19, TypeScript, Prisma 6 (PostgreSQL/Neon), Tailwind v4, `lucide-react`, existing `JsonLd`, `FoldText`, `MoroccoMap`, Playwright (`@playwright/test`), `scripts/check-i18n.js`.

**Spec:** `.agent/prompts/21-seo-architecture-search.md`

## Global Constraints

- Canonical production origin: `https://ihyaa.is-cool.dev` (`src/lib/seo-constants.ts`). Never use `.vercel.app` or dev URLs in canonicals, hreflang, sitemaps, or JSON-LD.
- Arabic homepage H1: `"برنامج إحياء الشبابي في المغرب"`, supporting subtitle: `"لقاءات تربوية، أنشطة شبابية، ورشات تكوينية ومبادرات هادفة تستلهم القيم الإسلامية وتسعى إلى تنمية الشباب."`
- English homepage H1: `"Ihyaa Youth Program in Morocco"`, supporting subtitle: `"Discover Ihyaa, a youth initiative in Morocco promoting Islamic values through educational gatherings, youth activities, cultural events and workshops."`
- Homepage Quranic verse stays as a supporting visual element (not `<h1>`), with **zero duplicated verse text** in rendered HTML.
- Keep `tests/home-content-social.spec.ts` constraints intact: homepage `<body>` text must NOT contain `/community|جمعية/i`, and `#contact` + `footer` must keep 3 `target="_blank"` social links each (`Facebook`, `Instagram`, `YouTube`) with exact `aria-label` values.
- Footer developer attribution must be plain text (no link): English `"Made by MDX"`, Arabic `"صُنع بواسطة MDX"` with `<bdi dir="ltr">MDX</bdi>`. Never translate or change capitalization of `MDX`.
- Zero `Soticy` references anywhere in the repo.
- Never index or leak private/draft/admin/auth routes (`/login`, `/signup`, `/admin/*`, `/profile`, `/chat`, `/messages`, `/book`, unpublished albums, inactive branches).
- Strict semantic theme tokens (`bg-background`, `text-foreground`, `bg-card`, `text-muted-foreground`, `border-border`, `bg-primary`), 5-layer stacking context (`relative isolate overflow-hidden`), RTL/LTR logical CSS (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`), 320px mobile safety, `prefers-reduced-motion` support.
- Strict 100% key parity between `locales/ar.json` and `locales/en.json` (`npm run check:i18n`).

## Review Focus

- **Middleware `/en` rewrite & dynamic slugs:** `/en/events/[slug]`, `/en/activities/[slug]`, `/en/branches/[slug]`, `/en/search`, `/en/about`, `/en/contact` must match `PUBLIC_LOCALIZABLE_PATTERN` without intercepting `/events/[slug]/book` or `/en/events/[slug]/book` as a public indexable page. Pin with Playwright middleware/canonical tests for `/en/events/[slug]`, `/en/activities/gatherings`, `/en/branches/[slug]`, and `/events/[slug]/book` (`noindex`).
- **Draft/private leakage in Search & Sitemap:** Inactive branches (`Branch.active === false`), draft albums (`Album.published === false`), `User`, `Booking`, `Message`, and `ContactMessage` must never appear in `/api/search`, `/api/v1/search`, `/search`, or `/sitemap.xml`. Pin with Playwright integration test creating a draft album + inactive branch and asserting 404 on direct route + exclusion from search and sitemap.
- **Arabic normalization & transliteration in Search:** Queries with Arabic diacritics (`إِحْيَاءُ`), alef/taa marbuta/alef maksura variants (`احياء`, `تنميه`, `شبابى`), English brand aliases (`Ihyaa Chababi`, `Ihyaa Youth Program`), and empty/oversized queries (`""`, `>120` chars) must behave safely without throwing or exposing SQL/regex errors. Pin with unit + API tests.
- **Duplicate HTML verse & Hero vitals/contrast:** Removing `.fold-text-sr-only` duplication on the verse while putting `<h1>` on the program title must preserve `h1Count === 1`, contrast >= 3, LCP < 2500ms, CLS <= 0.01, and existing `FoldText` `[data-rb="FoldText"]` contracts. Pin with updated `tests/hero-redesign-matrix.spec.ts` and `tests/seo-sitemap-robots-t6.spec.ts`.
- **LanguageSwitcher on `/en/*` vs non-localizable routes:** Switching from Arabic `/` -> `/en` and `/events` -> `/en/events` must navigate to the translated URL while preserving query params when present (e.g., `/search?q=...`), while switching on `/login` or `/admin` still updates client state without 404ing. Pin with Playwright route-equivalence tests.

---

### Task 1: Core SEO Foundation, Routing Infrastructure, Schema.org Helpers, Public Catalog & i18n

**Files:**
- Modify: `src/lib/seo-constants.ts`
- Modify: `src/lib/seo.ts`
- Modify: `src/lib/locale-links.ts`
- Modify: `src/middleware.ts`
- Create: `src/lib/public-catalog.ts`
- Modify: `src/lib/branches/public-data.ts`
- Modify: `locales/ar.json`
- Modify: `locales/en.json`
- Test: `tests/seo-foundation.unit.spec.ts`

**Interfaces:**
- Consumes: `src/lib/branches/public-data.ts` (`getPublicBranches`), `src/lib/public-home-data.ts` (`getCachedPublicEventsSummary`), `src/data/morocco/index.ts` (`MOROCCAN_REGIONS`, `MOROCCAN_PROVINCES`), `src/config/social.ts` (`SOCIAL_LINKS`), `src/lib/content.ts` (`EVENT`, `IMAGES`, `ACTIVITIES`).
- Produces:
  - `PUBLIC_LOCALIZABLE_PATTERN` exported or aligned across `src/middleware.ts` & `src/lib/locale-links.ts` covering `/`, `/about`, `/activities`, `/activities/[slug]`, `/events`, `/events/[slug]`, `/gallery`, `/gallery/albums/[slug]`, `/branches`, `/branches/[slug]`, `/contact`, `/search`, `/terms`, `/privacy`.
  - `getPublicBranchSlug(branch: { id: string; geoId?: string | null; nameEn?: string | null; nameAr: string }): string`
  - `getActivityCatalog(): ActivityDetail[]` & `getActivityBySlug(slug: string): ActivityDetail | null` (`gatherings`, `outings`, `dialogues`, `training`)
  - `getBranchBySlug(slug: string): Promise<PublicBranchDetail | null>`
  - `buildOrganizationJsonLd(siteUrl, branches)` updated with `name: "Ihyaa"` (and `alternateName: ["Ihyaa Youth Program", "Ihyaa Chababi", "برنامج إحياء الشبابي", "إحياء"]`), `description`, `logo`, `sameAs`, `contactPoint`, `areaServed`.
  - `buildEventJsonLd(...)` & `buildPlaceJsonLd(...)` helpers in `src/lib/seo.ts`.
  - `BrandPageShell` / `Breadcrumbs` shared helper types ready for T3/T4.

- [ ] **Step 1: Write the failing unit tests for public catalog, URL localization, and JSON-LD**

Create `tests/seo-foundation.unit.spec.ts` asserting:
1. `localizePublicHref` handles `/about`, `/activities/gatherings`, `/events/majlis-ihyaa`, `/branches/agadir`, `/contact`, `/search?q=ihyaa`, while leaving `/events/majlis-ihyaa/book`, `/login`, `/admin` unprefixed.
2. `getActivityBySlug("gatherings")` returns verified AR/EN title, description, image, and related event tags; `getActivityBySlug("unknown")` returns `null`.
3. `getPublicBranchSlug` produces stable deterministic slugs (`agadir`, `marrakech`, `branch-...`) and `buildOrganizationJsonLd("https://ihyaa.is-cool.dev")` includes `"Ihyaa"`, `"Ihyaa Youth Program"`, `"Ihyaa Chababi"`, `"برنامج إحياء الشبابي"`, `"إحياء"`, logo, contactPoint, and 3 `sameAs` links.
4. `buildPageMetadata` emits distinct canonical and reciprocal `ar`/`en`/`x-default` `alternates` for `/about`, `/en/about`, `/events/sample`, `/en/events/sample`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx playwright test tests/seo-foundation.unit.spec.ts --project=chromium`
Expected: FAIL (missing `src/lib/public-catalog.ts` and missing routes in `localizePublicHref`).

- [ ] **Step 3: Implement `src/lib/public-catalog.ts`, update `src/lib/seo.ts`, `src/lib/locale-links.ts`, `src/middleware.ts`, and add `locales/ar.json` + `locales/en.json` keys**

- Extend `PUBLIC_INDEXABLE_BASE_PATHS` in `src/lib/seo.ts` to include `/about`, `/activities`, `/events`, `/gallery`, `/branches`, `/contact`, `/terms`, `/privacy` (exclude `/search` from sitemap via `noindex, follow` on `/search` or keep `/search` `noindex, follow` so search-results pages aren't indexed as thin SERP pages, while navigable for users).
- Update `buildOrganizationJsonLd`, add `buildWebsiteJsonLd` (with `potentialAction: SearchAction` targeting `${siteUrl}/search?q={search_term_string}`), `buildEventJsonLd`, and `buildBranchJsonLd`.
- Create `src/lib/public-catalog.ts` containing the 4 real Ihyaa activity pillars (`gatherings`, `outings`, `dialogues`, `training`), verified organizational mission/values copy keys, branch slug resolver/lookup (using `getPublicBranches` + `MOROCCAN_REGIONS` + `MOROCCAN_PROVINCES`), and `getPublicBranchEvents` matching event `location` against branch city names.
- Update `src/middleware.ts` `PUBLIC_LOCALIZABLE_PATTERN` to:
  `/^\/(?:about|activities(?:\/[^/]+)?|events(?:\/(?!.*\/book$)[^/]+)?|gallery(?:\/albums\/[^/]+)?|branches(?:\/[^/]+)?|contact|search|terms|privacy)?$/`
- Add all new i18n keys (`seo.homeTitle` -> `"برنامج إحياء الشبابي في المغرب | Ihyaa"` / `"Ihyaa Youth Program in Morocco | Ihyaa"`, `seo.aboutTitle`, `seo.aboutDesc`, `seo.activitiesTitle`, `seo.activitiesDesc`, `seo.branchesTitle`, `seo.branchesDesc`, `seo.contactTitle`, `seo.contactDesc`, `seo.searchTitle`, `seo.searchDesc`, `hero.h1`, `hero.supportingDesc`, `aboutPage.*`, `activitiesPage.*`, `branchesPage.*`, `contactPage.*`, `search.*`, `breadcrumbs.*`, `footer.*` including `footer.madePrefix` / `footer.madeBrand`) identically in `locales/ar.json` and `locales/en.json`.

- [ ] **Step 4: Run unit tests, `check:i18n`, and `tsc --noEmit`**

Run: `npm run check:i18n && npx tsc --noEmit && npx playwright test tests/seo-foundation.unit.spec.ts --project=chromium`
Expected: PASS (100% i18n parity, 0 TS errors, all assertions green).

- [ ] **Step 5: Commit T1**

```bash
git add src/lib/seo.ts src/lib/seo-constants.ts src/lib/locale-links.ts src/lib/public-catalog.ts src/middleware.ts locales/ar.json locales/en.json tests/seo-foundation.unit.spec.ts
git commit -m "feat(seo): expand localizable IA routing, Schema.org helpers, catalog, and i18n [21-T1]"
```

---

### Task 2: Homepage Hero Restructuring, Single-Verse HTML, Internal Linking & Language Switcher

**Files:**
- Modify: `src/components/sections/hero.tsx`
- Modify: `src/components/sections/about.tsx`
- Modify: `src/components/sections/branches.tsx`
- Modify: `src/components/sections/program.tsx`
- Modify: `src/components/sections/glass-navbar.tsx`
- Modify: `src/components/sections/glass-navbar-mobile-drawer.tsx`
- Modify: `src/components/common/language-switcher.tsx`
- Modify: `src/lib/content.ts`
- Modify: `tests/hero-redesign-matrix.spec.ts`
- Modify: `tests/seo-sitemap-robots-t6.spec.ts`
- Modify: `tests/active-nav-pill.spec.ts`

**Interfaces:**
- Consumes: `src/lib/locale-links.ts` (`isLocalizablePublicPath`, `localizePublicHref`, `stripEnglishPrefix`), `locales/*.json` (`hero.h1`, `hero.supportingDesc`, `hero.title` for the supporting Quranic verse).
- Produces:
  - Homepage `<Hero />` with server-rendered `<h1>` displaying `"برنامج إحياء الشبابي في المغرب"` (AR) / `"Ihyaa Youth Program in Morocco"` (EN) via `<FoldText as="h1" ... />` (with `aria-label` and single visible text without duplicating the Quranic verse), supporting Quranic verse rendered once (`data-testid="hero-verse"` with no duplicate hidden span), supporting description matching spec, and internal links to `/events`, `/about`, `/activities`.
  - Updated `NAV_LINKS` in `src/lib/content.ts` (Home `/`, About `/about`, Activities `/activities`, Events `/events`, Gallery `/gallery`, Branches `/branches`, Contact `/contact`) with clean mobile drawer + desktop nav + search trigger.
  - `LanguageSwitcher` navigates to `/en/...` or `/...` on localizable public routes (preserving query string via `useSearchParams` / `window.location.search`) and updates cookie/localStorage.

- [ ] **Step 1: Update failing expectations in `tests/hero-redesign-matrix.spec.ts`, `tests/seo-sitemap-robots-t6.spec.ts`, and `tests/active-nav-pill.spec.ts` to enforce the new H1, single Quranic verse, and `/en` navigation**

Assert:
- On `/`: `h1` text is `"برنامج إحياء الشبابي في المغرب"` (contains single `h1`, not the Quranic verse).
- On `/en` (or switched to English): `h1` text is `"Ihyaa Youth Program in Morocco"`.
- Supporting verse `"أَوَمَن كَانَ مَيۡتٗا فَأَحۡيَيۡنَٰهُ"` / `"“And is one who was dead and We gave him life”"` appears **exactly once** in rendered HTML (`count === 1`).
- Clicking `LanguageSwitcher` on `/` navigates to `/en` and updates `<html lang="en" dir="ltr">`; clicking again returns to `/`.
- `bodies` on `/` still never contain `/community|جمعية/i`.

- [ ] **Step 2: Run affected specs to confirm they fail against current Hero & LanguageSwitcher**

Run: `npx playwright test tests/hero-redesign-matrix.spec.ts tests/seo-sitemap-robots-t6.spec.ts --project=chromium`
Expected: FAIL on new H1 and single-verse assertion.

- [ ] **Step 3: Implement Hero H1 + single verse, internal links, Navbar links, and LanguageSwitcher route navigation**

- In `src/components/sections/hero.tsx`:
  - Render supporting Quranic verse once inside a styled `<p data-testid="hero-verse">` (not `FoldText`, so zero duplicate `.fold-text-sr-only` + `.fold-text-visual` verse spans in HTML!).
  - Render `<FoldText as="h1" text={t("hero.h1")} ... />` for `"برنامج إحياء الشبابي في المغرب"` (AR) / `"Ihyaa Youth Program in Morocco"` (EN), ensuring visible SSR `<h1>` inside `<main>` with `hero-heading-word` and `hero-fold-piece` preserved so `FoldText` contrast/animation tests stay intact.
  - Render supporting description `{t("hero.supportingDesc")}` and CTAs linking to `/events` (`t("hero.ctaPrimary")`) and `/about` (`t("hero.ctaSecondary")`).
- In `src/components/sections/about.tsx`, `branches.tsx`, `program.tsx`: add semantic contextual links (`<Link href={localizePublicHref("/about", isEnUrl)}>`, `/activities`, `/branches`, `/contact`) while preserving `#about` 4 activity cards (`home-activity-card` + `#activities` count 0 on `/`), keeping `about-composition.spec.ts` passing.
- In `src/lib/content.ts`, `glass-navbar.tsx`, `glass-navbar-mobile-drawer.tsx`: include `NAV_LINKS` for Home, About, Activities, Events, Gallery, Branches, Contact cleanly without overflowing header width (`lg:flex`), keeping `active-nav-pill.spec.ts` links (`a[href="/"]`, `a[href="/events"]`, `a[href="/gallery"]`) working in both desktop and mobile drawer.
- In `src/components/common/language-switcher.tsx`: when switching to `en` on a localizable path (`isLocalizablePublicPath(pathname)`), set cookie + localStorage + `setLocale("en")` and `router.push(localizePublicHref(pathname + search, true))`; when switching to `ar` from `/en/*`, navigate to `stripEnglishPrefix(pathname) + search`. On non-localizable/auth/admin routes, fall back to `toggleLocale()`.

- [ ] **Step 4: Run Playwright tests (`hero-redesign-matrix`, `about-composition`, `reactbits`, `home-content-social`, `active-nav-pill`)**

Run: `npx playwright test tests/hero-redesign-matrix.spec.ts tests/about-composition.spec.ts tests/reactbits.spec.ts tests/home-content-social.spec.ts tests/active-nav-pill.spec.ts --project=chromium && npm run test:clean`
Expected: PASS across all themes/locales/widths.

- [ ] **Step 5: Commit T2**

```bash
git add src/components/sections/hero.tsx src/components/sections/about.tsx src/components/sections/branches.tsx src/components/sections/program.tsx src/components/sections/glass-navbar.tsx src/components/sections/glass-navbar-mobile-drawer.tsx src/components/common/language-switcher.tsx src/lib/content.ts tests/hero-redesign-matrix.spec.ts tests/seo-sitemap-robots-t6.spec.ts tests/active-nav-pill.spec.ts
git commit -m "feat(seo,hero): promote brand H1, deduplicate verse, add IA nav & bilingual switching [21-T2]"
```

---

### Task 3: Public Information Architecture Pages (`/about`, `/activities`, `/activities/[slug]`, `/events/[slug]`, `/branches`, `/branches/[slug]`, `/contact`)

**Files:**
- Create: `src/components/common/breadcrumbs.tsx`
- Create: `src/app/about/page.tsx`
- Create: `src/app/activities/page.tsx`
- Create: `src/app/activities/[slug]/page.tsx`
- Create: `src/app/events/[slug]/page.tsx`
- Create: `src/app/branches/page.tsx`
- Create: `src/app/branches/[slug]/page.tsx`
- Create: `src/app/contact/page.tsx`
- Modify: `src/components/sections/featured-event.tsx`
- Modify: `src/components/sections/past-events.tsx`
- Modify: `src/app/events/page.tsx`
- Test: `tests/seo-ia-pages.spec.ts`

**Interfaces:**
- Consumes: `src/lib/seo.ts` (`buildPageMetadata`, `buildWebPageJsonLd`, `buildBreadcrumbJsonLd`, `buildEventJsonLd`, `buildBranchJsonLd`), `src/lib/public-catalog.ts` (`getActivityCatalog`, `getActivityBySlug`, `getPublicBranchSlug`, `getBranchBySlug`, `getPublicBranchesWithSlugs`), `src/lib/services/events.ts` (`getEventByIdOrSlugForViewer`), `src/components/sections/contact.tsx` (`Contact`), `src/components/sections/branches.tsx` (`Branches`).
- Produces:
  - Server-rendered localized pages under both unprefixed AR and `/en/...` rewrite.
  - `Breadcrumbs` component (`nav[aria-label="Breadcrumb"]`) using `localizePublicHref` and RTL-aware chevrons.
  - Individual `/events/[slug]` page (and `/en/events/[slug]`) with `Event` JSON-LD, event details, image alt text, booking CTA to `/events/[slug]/book`, and link back to `/events`.
  - `/branches/[slug]` (and `/en/branches/[slug]`) with unique regional/provincial context, `MoroccoMap` focus, and related events matching the city — returning `notFound()` (real 404) for inactive/missing branches or invalid slugs.

- [ ] **Step 1: Write the failing Playwright spec `tests/seo-ia-pages.spec.ts`**

Test across AR (`/about`, `/activities`, `/activities/gatherings`, `/events/[slug]`, `/branches`, `/branches/[slug]`, `/contact`) and EN (`/en/about`, `/en/activities`, `/en/activities/gatherings`, `/en/events/[slug]`, `/en/branches`, `/en/branches/[slug]`, `/en/contact`):
- Unique `<title>`, `<meta name="description">`, single `<h1>`, reciprocal `hreflang` (`ar`, `en`, `x-default`), `canonical` matching `https://ihyaa.is-cool.dev...`, JSON-LD `BreadcrumbList` + page schema (`Event` on `/events/[slug]`), visible breadcrumbs, and 320px zero-overflow layout.
- Unknown activity/branch/event slugs and inactive branches return HTTP `404`.
- `/events/[slug]/book` still redirects unauthenticated users to `/login` and carries `noindex, nofollow`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx playwright test tests/seo-ia-pages.spec.ts --project=chromium`
Expected: FAIL (404 on new routes).

- [ ] **Step 3: Build `Breadcrumbs` and all 7 App Router pages + update `FeaturedEvent`/`PastEvents`/`EventsPage` internal links**

- Each page uses `PageBackground`, `GlassNavbar`, `<main>`, `<Breadcrumbs />`, `<JsonLd />`, and `Footer`.
- `/about`: verified identity of Ihyaa / Ihyaa Youth Program / Ihyaa Chababi / إحياء الشبابي, mission ("reviving Islamic values in the hearts of young people", uniting spirit, mind, and action), 4 core pillars linking to `/activities/[slug]`, active Moroccan branch count/links to `/branches`, and CTA to `/events` & `/contact`.
- `/activities` & `/activities/[slug]`: deep verified descriptions for `gatherings`, `outings`, `dialogues`, `training`, real imagery from `IMAGES` with descriptive AR/EN alt text, and internal links to `/events`, `/gallery`, `/branches`.
- `/events/[slug]`: fetches live DB event via `getEventByIdOrSlugForViewer(slug, session?.user?.id ?? null)` (returns `notFound()` when absent); renders `Event` JSON-LD, date/time/location, poster (`SmoothImage`), capacity badge, booking CTA (`/events/[slug]/book`), and back-link to `/events`. Also update `FeaturedEvent`, `PastEvents`, and `src/app/events/page.tsx` event JSON-LD `url` to link directly to `/events/${slug}`.
- `/branches` & `/branches/[slug]`: lists active branches with `MoroccoMap`, region/province context from `MOROCCAN_REGIONS`/`MOROCCAN_PROVINCES`, and matching upcoming/past events in that city so every branch page has genuine, non-templated data; inactive/unknown slugs return `notFound()`.
- `/contact`: dedicated Contact page reusing `<Contact />` plus verified phone (`0615789337`), branches link, and official social links.

- [ ] **Step 4: Run `tests/seo-ia-pages.spec.ts` + `tsc --noEmit` + `npm run check:i18n`**

Run: `npx tsc --noEmit && npm run check:i18n && npx playwright test tests/seo-ia-pages.spec.ts --project=chromium && npm run test:clean`
Expected: PASS.

- [ ] **Step 5: Commit T3**

```bash
git add src/components/common/breadcrumbs.tsx src/app/about/ src/app/activities/ src/app/events/[slug]/page.tsx src/app/events/page.tsx src/app/branches/ src/app/contact/ src/components/sections/featured-event.tsx src/components/sections/past-events.tsx tests/seo-ia-pages.spec.ts
git commit -m "feat(seo,ia): add about, activities, event detail, branches, and contact pages [21-T3]"
```

---

### Task 4: Multilingual Arabic/English Internal Search (`/api/search`, `/api/v1/search`, `/search`, Navbar Search)

**Files:**
- Create: `src/lib/search.ts`
- Create: `src/app/api/search/route.ts`
- Create: `src/app/api/v1/search/route.ts`
- Create: `src/components/search/site-search-dialog.tsx`
- Create: `src/components/search/search-results-view.tsx`
- Create: `src/app/search/page.tsx`
- Modify: `src/components/sections/glass-navbar.tsx`
- Modify: `src/components/sections/glass-navbar-mobile-drawer.tsx`
- Modify: `ROUTEING.md`
- Modify: `docs/MOBILE_API.md`
- Test: `tests/search-experience.spec.ts`

**Interfaces:**
- Consumes: `prisma.event`, `prisma.album` (`where: { published: true }`), `prisma.branch` (`where: { active: true }`), `src/lib/public-catalog.ts` (`getActivityCatalog`, `getStaticPublicPagesCatalog`), `src/lib/branches/uniqueness.ts` (`normalizeBranchNameKey`), `src/lib/api/v1/cors.ts` (`withV1`, `handleCorsPreflight`), `src/lib/rate-limit.ts` (`checkRateLimit`).
- Produces:
  - `normalizeSearchText(input: string): string` (strips Arabic diacritics `\p{M}`, tatweel `\u0640`, normalizes `أإآٱ -> ا`, `ة -> ه`, `ى -> ي`, Latin accents `NFD`, case-folds)
  - `expandBrandSearchTerms(query: string): string[]` (maps `"ihyaa"`, `"ihyaa program"`, `"ihyaa chababi"`, `"ihyaa youth program"`, `"إحياء"`, `"إحياء الشبابي"`, `"برنامج إحياء الشبابي"` across bilingual synonyms/transliterations)
  - `searchPublicSite(params: { query: string; locale?: "ar" | "en"; category?: SearchCategory | "all"; limit?: number }): Promise<PublicSearchResponse>`
  - Public endpoints `GET /api/search?q=...&locale=...&category=...&limit=...` and `GET /api/v1/search?...` (rate-limited, strict `no-store` or short cache, zero private/draft data, bounded query length <= 120).
  - `/search` (and `/en/search`) server+client page (`robots: { index: false, follow: true }`) + Navbar Search trigger/combobox (`Ctrl+K` / `/` optional or accessible button) with instant suggestions, category tabs (`all`, `events`, `activities`, `branches`, `albums`, `pages`), `<mark>` highlighted snippets, clear button, keyboard arrows/Enter/Escape, recent privacy-local searches (only non-PII short strings in `localStorage`), and empty-state suggestions.

- [ ] **Step 1: Write failing unit & E2E tests in `tests/search-experience.spec.ts`**

Assert:
1. Arabic normalization & transliteration: queries `"إِحْيَاءُ"`, `"احياء"`, `"إحياء الشبابي"`, `"برنامج إحياء الشبابي"`, `"Ihyaa"`, `"Ihyaa Program"`, `"Ihyaa Chababi"`, `"Ihyaa Youth Program"` all return non-empty relevant public results from `/api/search` and `/api/v1/search`.
2. Private/draft exclusion: create an inactive branch and an unpublished draft album + verify neither appears in `/api/search`, `/api/v1/search`, or `/search`; verify no user/booking/message fields exist in responses.
3. UI behavior in AR RTL & EN LTR (desktop + 320px mobile): navbar search opens, typing triggers debounced suggestions with highlighted matches, clear button resets query, keyboard navigation works, `/search?q=...` renders categorized results and helpful empty-state recommendations for nonsense query.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx playwright test tests/search-experience.spec.ts --project=chromium`
Expected: FAIL (`/api/search`, `/api/v1/search`, and `/search` missing).

- [ ] **Step 3: Implement `src/lib/search.ts`, API routes, `/search` page, Navbar instant search UI, and update `ROUTEING.md` + `docs/MOBILE_API.md`**

- `src/lib/search.ts`: single shared server search service with `normalizeSearchText`, bilingual brand/activity/city synonyms & transliteration map (e.g., مراكش/marrakech, أكادير/agadir, طاطا/tata, الرباط/rabat, إحياء/ihyaa, الشبابي/chababi/youth), database queries strictly scoped to public active branches (`active: true`), published albums (`published: true`), and public events (`Event` public columns only), scored & ranked cleanly, returning highlighted match ranges (`title`, `description`, `url`, `category`, `badge`, `meta`).
- `src/app/api/search/route.ts` & `src/app/api/v1/search/route.ts`: validate query (`q` trimmed, max 120 chars), `checkRateLimit`, return categorized results + quick suggestions.
- `src/components/search/site-search-dialog.tsx`: accessible search button in `GlassNavbar` & `GlassNavbarMobileDrawer` opening an instant search modal/popover with live debounced fetch, keyboard Up/Down/Enter/Escape, clear button, category chips, localized RTL/LTR layout, and "View all results" link to `/search?q=...`.
- `src/app/search/page.tsx` + `src/components/search/search-results-view.tsx`: SSR initial query execution + interactive filter tabs, term highlighting, loading/error/empty states, `robots: { index: false, follow: true }`.
- Update `ROUTEING.md` & `docs/MOBILE_API.md` with new public pages and `/api/v1/search` (100th `/api/v1/*` route).

- [ ] **Step 4: Run `tests/search-experience.spec.ts`, `tsc --noEmit`, `check:i18n`**

Run: `npx tsc --noEmit && npm run check:i18n && npx playwright test tests/search-experience.spec.ts --project=chromium && npm run test:clean`
Expected: PASS.

- [ ] **Step 5: Commit T4**

```bash
git add src/lib/search.ts src/app/api/search/ src/app/api/v1/search/ src/components/search/ src/app/search/ src/components/sections/glass-navbar.tsx src/components/sections/glass-navbar-mobile-drawer.tsx ROUTEING.md docs/MOBILE_API.md tests/search-experience.spec.ts
git commit -m "feat(search): add multilingual AR/EN site search API, instant UI, and /search page [21-T4]"
```

---

### Task 5: Footer Redesign ("Made by MDX"), Sitemap/Robots/IndexNow & SEO Docs Update

**Files:**
- Modify: `src/components/sections/footer.tsx`
- Modify: `src/app/sitemap.ts`
- Modify: `src/app/robots.ts`
- Modify: `src/lib/indexnow.ts`
- Modify: `docs/seo/KEYWORD_STRATEGY.md`
- Modify: `docs/seo/SEO_AUDIT.md`
- Modify: `docs/seo/search-console/SEO_METADATA_REPORT.md`
- Modify: `docs/seo/search-console/sitemap.xml`
- Modify: `docs/seo/search-console/URL_SUBMISSION_LIST.txt`
- Modify: `tests/seo-sitemap-robots-t6.spec.ts`
- Test: `tests/footer-mdx.spec.ts`

**Interfaces:**
- Consumes: `src/lib/public-catalog.ts` (`getActivityCatalog`, `getPublicBranchSlug`), `src/lib/branches/public-data.ts` (`getPublicBranches`), `src/lib/seo.ts` (`PUBLIC_INDEXABLE_BASE_PATHS`, `getLocalizedPath`).
- Produces:
  - Redesigned responsive `Footer` containing all 9 requested sections: (1) Ihyaa identity & description, (2) Main navigation (`/`, `/about`, `/contact`, `/search`), (3) Activities & Events (`/events`, `/activities`, `/gallery`, `/branches`), (4) Important pages (`/about`, `/branches`, `/book`), (5) Privacy & Terms (`/privacy`, `/terms`), (6) Language switching (`LanguageSwitcher` or localized toggle link), (7) Verified official social profiles (exactly 3 `target="_blank"` anchors: Facebook, Instagram, YouTube matching `home-content-social.spec.ts`), (8) Copyright, (9) Developer credit:
    - EN: `Made by ` + `<bdi dir="ltr">MDX</bdi>` -> `"Made by MDX"`
    - AR: `صُنع بواسطة ` + `<bdi dir="ltr">MDX</bdi>` -> `"صُنع بواسطة MDX"` (plain text, `dir="ltr"`, visually distinct styling).
  - Updated `src/app/sitemap.ts` including static indexable pages (`/`, `/about`, `/activities`, `/events`, `/gallery`, `/branches`, `/contact`, `/terms`, `/privacy`), activity slugs (`/activities/[slug]`), published albums (`/gallery/albums/[slug]`), events (`/events/[slug]`), and active branches (`/branches/[slug]`) with reciprocal `ar`/`en`/`x-default` alternates — excluding `/search`, `/login`, `/signup`, `/book`, `/events/*/book`, `/admin`, `/profile`, draft albums, inactive branches.
  - Updated `src/app/robots.ts` and `src/lib/indexnow.ts` allowlisting the new public routes while preserving all private/booking disallows.
  - Updated `docs/seo/*` mapping/route-migration/metadata/sitemap exports.

- [ ] **Step 1: Write failing Playwright tests in `tests/footer-mdx.spec.ts` and update `tests/seo-sitemap-robots-t6.spec.ts`**

Assert:
- `footer` displays `"صُنع بواسطة MDX"` in Arabic RTL with `<bdi dir="ltr">MDX</bdi>` and `"Made by MDX"` in English LTR, plain text (not an `<a>`), exact capitalization `MDX`, zero `Soticy` anywhere in DOM or repo.
- Footer includes brand identity, main nav, activities & events, important pages, privacy/terms, language switch control, 3 social links, and copyright, with zero horizontal overflow at `320px`, `768px`, and `1440px`.
- `sitemap.xml` includes `/`, `/about`, `/activities`, `/activities/gatherings`, `/events`, `/events/[slug]`, `/gallery`, `/branches`, `/branches/[slug]`, `/contact`, `/terms`, `/privacy` (and `/en/...` equivalents), excludes `/search`, `/login`, `/book`, `/admin`, draft albums, and inactive branches.
- `robots.txt` allows new public pages and keeps private + `/events/*/book` + `/login` disallows.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx playwright test tests/footer-mdx.spec.ts tests/seo-sitemap-robots-t6.spec.ts --project=chromium`
Expected: FAIL on footer attribution and missing sitemap entries.

- [ ] **Step 3: Implement Footer redesign, `sitemap.ts`, `robots.ts`, `indexnow.ts`, and `docs/seo/*` updates**

- Update `src/components/sections/footer.tsx`: 4-column desktop grid + compact bottom utility bar with language switch, legal links, copyright, and `<p data-testid="footer-developer-credit">...<bdi dir="ltr" className="font-heading font-bold tracking-wide text-brass">MDX</bdi></p>`. Ensure social links remain exactly 3 `target="_blank"` anchors with `aria-label={t(social.ariaLabelKey)}` and `size-11` (`>= 44px`). Ensure `footer a[href="/terms"]` or `footer a[href="/en/terms"]` works cleanly for `tests/legal-pages.spec.ts`.
- Update `src/app/sitemap.ts`, `src/app/robots.ts`, `src/lib/indexnow.ts`, and `docs/seo/*`.

- [ ] **Step 4: Run `tests/footer-mdx.spec.ts`, `tests/seo-sitemap-robots-t6.spec.ts`, `tests/home-content-social.spec.ts`, `tests/legal-pages.spec.ts`**

Run: `npx playwright test tests/footer-mdx.spec.ts tests/seo-sitemap-robots-t6.spec.ts tests/home-content-social.spec.ts tests/legal-pages.spec.ts --project=chromium && npm run test:clean`
Expected: PASS.

- [ ] **Step 5: Commit T5**

```bash
git add src/components/sections/footer.tsx src/app/sitemap.ts src/app/robots.ts src/lib/indexnow.ts docs/seo/ tests/footer-mdx.spec.ts tests/seo-sitemap-robots-t6.spec.ts
git commit -m "feat(footer,seo): redesign footer with Made by MDX and update sitemap, robots & SEO docs [21-T5]"
```

---

### Task 6: Final Verification, Multi-Viewport/A11y/Security Checks, Artifact Cleanup & Final Report

**Files:**
- Modify: `scripts/run-test-suite.mjs` (register new specs in `unit`/`ui`/`security` suites if applicable)
- Modify: `.agent/tasks/21-seo-architecture-search.md` & `.agent/STATE.md` & `.agent/DONE.md` (archive when complete)

- [ ] **Step 1: Register new Playwright specs in `scripts/run-test-suite.mjs`**

Add `tests/seo-foundation.unit.spec.ts` to `unit`, `tests/seo-ia-pages.spec.ts`, `tests/search-experience.spec.ts`, `tests/footer-mdx.spec.ts` to `ui`.

- [ ] **Step 2: Run full static & production build gates**

Run:
```bash
npm run check:i18n
npx tsc --noEmit
npm run lint
NODE_OPTIONS="--max-old-space-size=2048" npm run build
```
Expected: 100% i18n parity, 0 TS errors, 0 ESLint errors, clean `next build`.

- [ ] **Step 3: Run targeted Playwright suites covering SEO, search, footer, navigation, accessibility, and seams**

Run:
```bash
npx playwright test tests/seo-foundation.unit.spec.ts tests/seo-ia-pages.spec.ts tests/search-experience.spec.ts tests/footer-mdx.spec.ts tests/seo-sitemap-robots-t6.spec.ts tests/hero-redesign-matrix.spec.ts tests/about-composition.spec.ts tests/active-nav-pill.spec.ts tests/home-content-social.spec.ts tests/home-section-seams.spec.ts tests/accessibility-axe.spec.ts tests/legal-pages.spec.ts tests/error-pages.spec.ts tests/booking-flow.spec.ts tests/reactbits.spec.ts --project=chromium
npm run test:clean
```
Also verify zero `Soticy` occurrences via `grep` and inspect `/tmp/opencode` / repo root for leftover screenshots/traces.

- [ ] **Step 4: Commit T6, update `.agent` tracking, and push `dev`**

```bash
git add scripts/run-test-suite.mjs
git commit -m "chore(tests): register SEO IA, search, and footer Playwright specs [21-T6]"
git push origin dev
```

- [ ] **Step 5: Deliver all 18 required final report sections with exact verified evidence**
