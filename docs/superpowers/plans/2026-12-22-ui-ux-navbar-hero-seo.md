# Ihyaa UI/UX Refinement, Responsive Navigation & Advanced SEO Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the responsive navbar for spaciousness and uncramped auth controls, restore the Quranic verse as the hero's visual focal point while preserving the semantic SEO `<h1>`, elevate all public IA pages (starting with About reusing `group-portrait`) with shared design primitives and zero button/layout instability, and refine verified branded SEO metadata/Schema.org signals.

**Architecture:** Keep the existing Next.js 16 App Router, `/en` middleware rewrites, Tailwind v4 semantic tokens (`light`, `sunset`, `amoled`, `black`), 5-layer stacking contract, and Task Set 21 search/footer/sitemap systems intact. Extract reusable page-shell primitives (`PageHeader`, subtle category accent tokens, button sizing consistency) and implement breakpoint-driven responsive navigation (`xl+` full, `lg–xl` grouped "More" dropdown, `<lg` drawer) alongside a `FoldText`-backed Quranic verse hero composition with clean CSS-scaled semantic `<h1>`.

**Tech Stack:** Next.js 16.4.6, React 19, TypeScript, Tailwind CSS v4, Radix DropdownMenu (`radix-ui`), Lucide icons, `FoldText`, Prisma/Neon (`dev` branch), Playwright (`@playwright/test`), `@axe-core/playwright`.

**Spec:** Current prompt — "IHYAA — UI/UX REFINEMENT, RESPONSIVE NAVIGATION & ADVANCED SEO ENHANCEMENTS"

## Global Constraints

- Preserve all Task Set 21 work: `/en` routes, canonicals, reciprocal `hreflang`, sitemap/robots/IndexNow, multilingual internal search (`/api/search`, `/api/v1/search`, `/search`), and footer attribution (`Made by MDX` / `صُنع بواسطة MDX` with `<bdi dir="ltr">MDX</bdi>`, plain text, zero `Soticy`).
- Strict semantic theme tokens across `light`, `sunset`, `amoled`, `black`; no hardcoded hex/RGB or `bg-white`/`text-black`.
- Strict 5-layer stacking context (`relative isolate overflow-hidden`), zero negative z-indexes inside default stacking contexts.
- Bilingual parity (`npm run check:i18n`): 100% key parity between `locales/ar.json` and `locales/en.json`.
- Zero horizontal overflow across 320px, 375px, 430px, 768px, 1024px, 1280px, 1440px, 1920px in both `ar` (RTL) and `en` (LTR).
- Homepage semantic `<h1>` MUST remain `"برنامج إحياء الشبابي في المغرب"` (AR) / `"Ihyaa Youth Program in Morocco"` (EN); Quranic verse (`"أَوَمَن كَانَ مَيۡتٗا فَأَحۡيَيۡنَٰهُ"` / `"“And is one who was dead and We gave him life”"`) is NOT a heading tag, appears once in DOM HTML, and is visually the largest focal text in `#home`.
- Homepage `<body>` must continue NOT to contain `/community|جمعية/i` (`tests/home-content-social.spec.ts`), and `#contact` + `footer` keep 3 `target="_blank"` official social links each.
- Never fabricate organizational details, addresses, registrations, ratings, or statistics.
- Do not push or merge to `main` without explicit authorization. Clean up screenshots/traces/reports after visual verification.

## Review Focus

- **Navbar auth/CTA compression & dropdown clipping at 1024px–1280px (`lg`–`xl`):** Removing `overflow-hidden` or keeping dropdowns outside clipped containers so "More" (`nav.more`) menu opens cleanly; Login/Signup buttons maintain `min-h-9`/`min-h-10`, readable horizontal padding, `whitespace-nowrap`, and primary/secondary hierarchy without wrapping or shrinking.
- **Active nav pill (`layoutId="active-nav-pill"`) when active route is inside "More" dropdown:** Both `tests/active-nav-pill.spec.ts` (`/` -> `/events` -> `/gallery`) and active state highlighting inside the "More" trigger/menu item must preserve `aria-current="page"` and visible `span.bg-primary` on primary links.
- **Hero `<h1>` vs Quranic verse contrast, line-count, CLS <= 0.01, and `FoldText` readiness:** Putting `FoldText` (`as="p"` or `as="div"` with `data-testid="hero-verse"`) on the prominent Quranic verse while rendering the semantic `<h1>` (`"برنامج إحياء الشبابي في المغرب"` / `"Ihyaa Youth Program in Morocco"`) as the subtle introductory brand label above it preserves `h1` count = 1, single verse occurrence in HTML, `[data-rb="FoldText"]` + `data-fold-state="ready"`, and `CLS <= 0.01`.
- **About page image reuse (`group-portrait`) & 320px/CLS safety:** Reusing `IMAGES.groupPortraitHero` / `groupPortraitLoader` inside an explicit `aspect-[4096/3032]` container with `sizes` avoids CLS and stock-image duplication while fitting 320px mobile cleanly.
- **Theme-toggle, language-switcher & RTL dropdown positioning:** Compact `LanguageSwitcher` (`Globe` + visible `AR`/`EN` badge/code, accessible `aria-label` + `title` tooltip, preserving `data-testid="language-switcher-btn"`) works across navbar, mobile drawer, and footer; Radix/menu dropdowns align cleanly in `dir="rtl"` and `dir="ltr"` and close on `Escape`.

---

## Phase 1 Audit Summary (Recorded)

1. **Navbar (`src/components/sections/glass-navbar.tsx`, `language-switcher.tsx`, `theme-toggle.tsx`, `glass-navbar-mobile-drawer.tsx`):**
   - Currently shows all 7 `NAV_LINKS` (`Home`, `About`, `Activities`, `Events`, `Gallery`, `Branches`, `Contact`) + optional `Chat` at `lg` (`1024px+`). Combined with `LanguageSwitcher` ("English"/"العربية" full string), `Search`, `ThemeToggle`, `Book`, and `Login`+`Signup`, `1024px–1279px` becomes severely crowded and squeezes auth buttons (`px-3.5 py-1.5` text wrapping/cramping), especially in Arabic where labels like `تسجيل الدخول` and `إنشاء حساب` are wider.
   - `<nav>` currently has `overflow-hidden`, which risks clipping any nested dropdown menu.
   - `Signup` currently looks visually similar to `Login` instead of a clear primary/secondary button hierarchy.
2. **Homepage Hero (`src/components/sections/hero.tsx`, `hero.module.css`):**
   - Currently `p[data-testid="hero-verse"]` is small (`text-base sm:text-lg`) and `FoldText as="h1"` is large (`clamp(2.4rem,3.2vw,3.3rem)`), inverting the visual focal point.
   - Restoring `FoldText` (`as="p"`, `data-testid="hero-verse"`) on the Quranic verse at display scale (`clamp(1.75rem,4.6vw,3.4rem)` / responsive) with `<h1>` styled as an elegant introductory brand pill/label above it makes the Quranic verse dominate visually while keeping `"برنامج إحياء الشبابي في المغرب"` / `"Ihyaa Youth Program in Morocco"` as the sole semantic `<h1>`.
3. **Public IA Pages:**
   - `src/app/about/page.tsx`: Currently displays `IMAGES.logoCircle` in the hero card instead of `IMAGES.groupPortraitHero`. Needs an editorial mission/story anchor using the homepage group portrait image meaningfully.
   - `src/app/activities/page.tsx` & `[slug]/page.tsx`: Cards look uniform; need category-specific subtle accent identity (icon/badge/surface nuance), stronger detail intro, and cleaner links to events/branches/gallery.
   - `src/app/events/page.tsx`, `events-header.tsx`, `featured-event.tsx`, `past-events.tsx`, `events/[slug]/page.tsx`: Can improve visual hierarchy, scannable metadata strips, and consistent button tokens (especially `featured-event` / `events/[slug]`).
   - `src/app/branches/page.tsx` & `[slug]/page.tsx`: Currently renders a plain card grid directly above `<Branches />` which renders chips + map, causing duplicate discovery UI. Should unify into a crisp region-grouped or concise directory + interactive map experience with clear branch detail hierarchy.
   - `src/app/contact/page.tsx` & `src/components/sections/contact.tsx`: Currently double-stacks padding (`pb-10` + `py-24`) and hides the shared header on `/contact`; needs cohesive page intro + streamlined contact section without oversized full-width buttons.
   - `src/app/gallery/page.tsx` & `gallery-page-content.tsx` & `album-detail-content.tsx`: Missing visible `<Breadcrumbs />`, inconsistent top padding vs other IA pages, and album card presentation can be tightened without layout shifts.
4. **SEO Signals (`src/lib/seo.ts`, metadata across public routes):**
   - `BRAND_ALTERNATE_NAMES` currently lists 4 aliases; expanding with the remaining verified brand names (`"Ihyaa Program"`, `"Ihyaa Youth Initiative"`, `"Ihyaa Morocco"`, `"Ihyaa Youth Organization"`, `"برنامج إحياء"`, `"مبادرة إحياء الشبابية"`, `"برنامج إحياء الشبابي بالمغرب"`) in `Organization`/`WebSite` JSON-LD and verifying `search.ts` normalization covers diacritics and aliases improves branded search entity alignment without keyword stuffing or invented claims.
   - Audit `about`, `activities`, `branches`, `contact`, `gallery` metadata for unique `ogImage` / `alternates` / concise natural descriptions.

---

### Task 1: Responsive Navbar Redesign (`T1`)

**Files:**
- Modify: `src/lib/content.ts` (split or tag primary vs secondary `NAV_LINKS` cleanly while preserving `FOOTER_LINKS`)
- Modify: `src/components/common/language-switcher.tsx` (add `variant?: "compact" | "full"`, `Globe` icon + visible `AR` / `EN` badge in compact navbar mode, accessible `aria-label` + `title` tooltip, preserve `data-testid="language-switcher-btn"`)
- Modify: `src/components/sections/glass-navbar.tsx` (remove clipping blocker on dropdown, responsive breakpoints: `xl+` shows full primary + secondary links; `lg`–`xl` shows primary links (`Home`, `About`, `Activities`, `Events`, `Gallery`) + accessible `More` dropdown (`Branches`, `Contact`, plus `Search` link or quick jump); uncramped auth buttons (`Login` quiet secondary ghost/outline + `Signup` primary `bg-brass-gradient` / `bg-primary` with `min-h-10 px-4 whitespace-nowrap shrink-0`), keyboard + Escape accessible dropdowns)
- Modify: `src/components/sections/glass-navbar-mobile-drawer.tsx` (keep mobile drawer clean, well-organized, `compact={false}` full language switcher)
- Modify: `locales/ar.json`, `locales/en.json` (add `nav.more`, `nav.moreAria`, `lang.shortAr`, `lang.shortEn`, `nav.primaryNavAria`)
- Test: `tests/navbar-responsive.spec.ts` (new regression spec covering 320, 375, 430, 768, 1024, 1280, 1440, 1920 in AR/EN + Light/Dark/AMOLED + Escape key + zero button cramping)

**Implementation Notes:**
- Keep `header nav` transparent-top (`bg-transparent`, `border-transparent`, no `backdrop-blur-xl`) and scrolled (`backdrop-blur-xl`, `shadow-layered`) class contract intact so `tests/navbar-scroll-behavior.spec.ts` passes.
- Keep `header nav ul a[href="/"]`, `a[href="/events"]`, `a[href="/gallery"]` directly in `ul` at `lg+` (`1024px+`) with `<LazyActiveNavPill />` (`span.bg-primary`) and `aria-current="page"` so `tests/active-nav-pill.spec.ts` (which runs at 1280px default) passes unchanged.
- Ensure `More` dropdown (`DropdownMenu` from `@/components/ui/dropdown-menu` with `dir={locale === "ar" ? "rtl" : "ltr"}`) portals cleanly, closes on `Escape` and route change, highlights `More` trigger when `/branches` or `/contact` is active at `lg–xl`, and works seamlessly in RTL.

- [ ] **Step 1: Add i18n keys (`nav.more`, `nav.moreAria`, `nav.primaryNavAria`, `lang.codeAr`, `lang.codeEn`) to `locales/ar.json` and `locales/en.json` and run `npm run check:i18n`.**
- [ ] **Step 2: Update `src/lib/content.ts` to annotate `PRIMARY_NAV_LINKS` vs `SECONDARY_NAV_LINKS` (keeping `NAV_LINKS` exported as combined array for backward compatibility).**
- [ ] **Step 3: Upgrade `src/components/common/language-switcher.tsx` to support `variant="compact"` (`Globe` + `AR`/`EN` pill + `title` tooltip + accessible `aria-label`) for the desktop navbar while keeping full label option for drawer/footer.**
- [ ] **Step 4: Redesign `src/components/sections/glass-navbar.tsx` for intentional space hierarchy across `xl` (all links), `lg` (core links + `More` Radix DropdownMenu), and `<lg` (mobile trigger), with uncramped `Login` (quiet) + `Signup` (strong primary) buttons (`shrink-0 whitespace-nowrap min-h-9`), RTL-aware alignment, and clean visual balance across all 4 themes.**
- [ ] **Step 5: Write `tests/navbar-responsive.spec.ts` verifying zero horizontal overflow, zero auth button compression/wrapping, readable button dimensions, `More` dropdown open/Escape/RTL behavior at 1024px, and compact `AR`/`EN` globe switcher.**
- [ ] **Step 6: Run `npm run check:i18n`, `npx tsc --noEmit`, and Playwright (`tests/navbar-responsive.spec.ts tests/navbar-auth.spec.ts tests/navbar-scroll-behavior.spec.ts tests/active-nav-pill.spec.ts`) and commit `feat(navbar): redesign responsive navbar, compact language switcher & uncramped auth actions`.**

---

### Task 2: Homepage Hero — Quranic Verse Focal Point + Semantic `<h1>` (`T2`)

**Files:**
- Modify: `src/components/sections/hero.tsx`
- Modify: `src/components/sections/hero.module.css`
- Modify: `locales/ar.json`, `locales/en.json` (ensure `hero.h1` and `hero.programName` work cleanly; keep `"برنامج إحياء الشبابي في المغرب"` / `"Ihyaa Youth Program in Morocco"` as the semantic `<h1>` text, and verify how `hero.programName` vs `hero.h1` is displayed)
- Modify/Verify: `tests/hero-redesign-matrix.spec.ts` (update only if element hierarchy assertions like `headingLines` on `h1` vs `[data-testid="hero-verse"]` need adjusting for the small introductory `<h1>`, while keeping `EXPECTED_HEADLINE`, `EXPECTED_VERSE`, single verse occurrence, contrast >= 3, `CLS <= 0.01`, `LCP < 2500ms`, zero overlap)

**Design Plan (Frontend Design Pass):**
- **Hierarchy:**
  1. Top element inside `hero-copy`: Small, refined introductory label `<h1 className="...">` containing `t("hero.h1")` (`برنامج إحياء الشبابي في المغرب` / `Ihyaa Youth Program in Morocco`) styled as an understated pill/badge-line (`text-xs sm:text-sm font-semibold tracking-wide text-foreground/85` with subtle brass dot & soft border, NO all-caps forced on Arabic, `min-h` reserved). Wait: check user prompt carefully:
     - "Above it, show a small introductory brand label: Arabic: برنامج إحياء الشبابي / English: Ihyaa Youth Program"
     - "The actual HTML heading hierarchy must remain: One primary `<h1>` representing the Ihyaa Youth Program. ... Preserve the existing localized H1 wording: Arabic: `برنامج إحياء الشبابي في المغرب` / English: `Ihyaa Youth Program in Morocco`. You may use CSS to make the semantic H1 visually smaller than the verse."
     - Putting `t("hero.h1")` (`برنامج إحياء الشبابي في المغرب` / `Ihyaa Youth Program in Morocco`) inside the small introductory `<h1>` (styled gracefully, visually quiet and compact, e.g., `text-sm sm:text-base font-semibold text-foreground/85` with subtle accent marker) satisfies BOTH the introductory brand label AND the exact preserved H1 wording without creating duplicate H1s or hidden SEO text!
  2. Focal element directly below `<h1>`: `<FoldText as="p" data-rb="FoldText" data-testid="hero-verse" text={supportingVerse} ... />` rendered large, luminous, and commanding (`text-[clamp(1.75rem,5.4vw,2.9rem)] lg:text-[clamp(2.25rem,3.4vw,3.35rem)]`), using `Noto Kufi Arabic` / display styling with comfortable `leading-[1.4]` in Arabic (so diacritics/tashkeel never clip vertically!) and `leading-[1.15]` in English, subtle warm gradient/brass-main tone (`var(--hero-title-start)` -> `var(--hero-title-end)`), and gentle ambient glow behind the copy column without heavy decoration.
  3. Below the verse: concise `supportingDesc` paragraph (`max-w-[34rem]`) + stable primary/secondary CTA buttons (`min-h-12`, comfortable padding, no cramped fixed `w-40` clipping long translated labels).
- **CLS & Contrast Guardrails:**
  - Reserve `min-h` on `h1`, `[data-testid="hero-verse"]`, and `supportingDesc` so font swap + FoldText mount produce `CLS <= 0.01`.
  - Keep `data-testid="hero-fold-piece"` contrast >= 3 against `--background` across all 4 themes (`light`, `sunset`, `amoled`, `black`).
  - Keep `FoldText` `[data-rb="FoldText"]` + `data-fold-state="ready"` + `[data-testid="hero-heading-word"]` attributes working so `tests/reactbits.spec.ts` and `tests/hero-redesign-matrix.spec.ts` stay green.

- [ ] **Step 1: Update `src/components/sections/hero.tsx` and `src/components/sections/hero.module.css` so `<h1>` is the refined introductory label (`t("hero.h1")`) above the large focal Quranic verse (`<FoldText as="p" data-testid="hero-verse" ... />`), reserving space (`min-h`) for zero CLS and clean diacritic line-height.**
- [ ] **Step 2: Ensure hero CTA buttons (`Explore events` / `About the program`) use flexible `min-w-[10rem]` + `px-6` instead of rigid `w-40` so translations never clip or wrap awkwardly.**
- [ ] **Step 3: Review `tests/hero-redesign-matrix.spec.ts` contrast selector (`#home h1 [data-testid='hero-fold-piece']` -> `#home [data-testid='hero-fold-piece']`) and heading/verse checks so it validates the restored verse focal hierarchy + semantic `<h1>` + `CLS <= 0.01` + `LCP < 2500ms`.**
- [ ] **Step 4: Run `npx playwright test tests/hero-redesign-matrix.spec.ts tests/hero-image-shadow.spec.ts tests/reactbits.spec.ts` and commit `feat(hero): restore Quranic verse as visual focal point with semantic H1`.**

---

### Task 3: Shared Design Primitives & Public Page Redesign (`T3`)

**Files:**
- Create: `src/components/common/page-header.tsx` (reusable, editorial `PageHeader` with integrated `<Breadcrumbs />`, subtle ambient radial glow, kicker pill, `<h1>`, concise lead, and optional action slot — keeping 5-layer stacking context and consistent spacing below fixed navbar)
- Modify: `src/app/about/page.tsx` (editorial story/mission hero pairing `t("aboutPage.*")` with a meaningful framed showcase of `IMAGES.groupPortraitHero` (`group-portrait`) connected to Ihyaa's identity in Morocco — NOT a duplicate of the homepage hero blob, instead an architectural rounded frame with subtle corner brass accent, aspect-locked `4096/3032`, contextual caption tied to Ihyaa's gatherings, plus refined mission/branches split and 4 activity track links)
- Modify: `src/app/activities/page.tsx` & `src/app/activities/[slug]/page.tsx` & `src/lib/public-catalog.ts` (distinct visual accents/tokens per activity track — spiritual amber/brass for Gatherings, vibrant emerald for Outings, sky/teal-muted or primary for Dialogues, warm terracotta/gold-deep for Training — distinct editorial card compositions, clear detail intro, highlights + audience split, and direct links to matching upcoming/past events & gallery)
- Modify: `src/app/events/page.tsx`, `src/components/sections/events-header.tsx`, `src/components/sections/featured-event.tsx`, `src/components/sections/past-events.tsx`, `src/app/events/[slug]/page.tsx` (clean `Breadcrumbs` integration on `/events`, polished filter bar with `min-h-10` consistent pills, cleaner event detail identity with scannable schedule/location/capacity strip and balanced action buttons)
- Modify: `src/app/branches/page.tsx` & `src/app/branches/[slug]/page.tsx` (eliminate duplicated branch list above `<Branches />` — turn `/branches` top into a concise `PageHeader` + region stats summary pills, followed seamlessly by the interactive `<Branches />` map & region directory + quick branch cards; polish `/branches/[slug]` detail layout with structured location facts & activities)
- Modify: `src/app/contact/page.tsx` & `src/components/sections/contact.tsx` (eliminate awkward double padding on `/contact`, integrate `PageHeader` cleanly with `Contact` via `embedded` prop so `/contact` feels cohesive and buttons aren't oversized)
- Modify: `src/app/gallery/page.tsx`, `src/components/sections/gallery-page-content.tsx`, `src/components/sections/album-detail-content.tsx`, `src/components/gallery/album-stack.tsx` (add `<Breadcrumbs />` UI matching JSON-LD, refine header/tab alignment & spacing, preserve `containIntrinsicSize` + aspect ratios to avoid image-load layout shifts)
- Modify: `locales/ar.json`, `locales/en.json` (any clean copy additions needed for About image caption, Gallery breadcrumbs, Activities track subtitles — strictly grounded in existing facts, zero fabricated claims)

**Visual Differentiation Rules (Anti-Template Guardrail):**
- **About:** Editorial 2-column identity anchor showcasing `group-portrait` in a crisp architectural frame with Morocco/values story + asymmetrically paired Mission & Morocco Footprint bands + 4 compact activity track strips.
- **Activities:** Horizontal editorial bands on desktop (alternating media/copy or distinct top-bordered track badges) rather than 4 identical vertical SaaS cards; each track gets its own subtle semantic tint & icon treatment.
- **Events:** Scannable status/date/location pill strip, clear distinction between Open for Booking (elevated featured spotlight) and Past Archive (clean poster grid), plus structured Event Detail summary block.
- **Branches:** Unified discovery — `PageHeader` + concise regional overview flowing straight into interactive `MoroccoMap` + filterable city directory (each city chip/card linking directly to `/branches/[slug]`), without repeating the exact same list twice.
- **Contact:** Compact `PageHeader` + streamlined two-column Form & Direct Channels (`Phone`, `Location`, 3 official social channels) with well-proportioned `min-h-11` buttons.
- **Gallery:** Crisp header + Breadcrumbs + stable segmented `Photos | Albums` switcher + `AlbumStack` cards + zero-shift `aspect-square` photo grid.

- [ ] **Step 1: Create `src/components/common/page-header.tsx` and add any grounded i18n keys (`aboutPage.photoCaption`, `activitiesPage.trackLabel`, etc.) to `locales/ar.json` & `locales/en.json`.**
- [ ] **Step 2: Redesign `src/app/about/page.tsx` with `PageHeader` and a meaningful, aspect-locked `IMAGES.groupPortraitHero` editorial composition + structured Mission/Branches/Pillars sections.**
- [ ] **Step 3: Redesign `src/app/activities/page.tsx` and `src/app/activities/[slug]/page.tsx` with distinct category visual accents, improved reading hierarchy, and cross-links to events/branches/gallery.**
- [ ] **Step 4: Refine `src/app/events/page.tsx`, `src/components/sections/events-header.tsx`, `src/components/sections/featured-event.tsx`, `src/components/sections/past-events.tsx`, and `src/app/events/[slug]/page.tsx` (adding visible `Breadcrumbs` on `/events`, consistent button sizing, and scannable event detail badges/metadata).**
- [ ] **Step 5: Redesign `src/app/branches/page.tsx` and `src/app/branches/[slug]/page.tsx` (removing duplicated list UX, keeping interactive map + directory unified, refining branch detail structure).**
- [ ] **Step 6: Refine `src/app/contact/page.tsx` & `src/components/sections/contact.tsx` (`embedded` mode on `/contact` to fix double vertical spacing and button proportions without changing homepage `#contact` social links).**
- [ ] **Step 7: Refine `src/app/gallery/page.tsx`, `src/components/sections/gallery-page-content.tsx`, and `src/components/sections/album-detail-content.tsx` (visible `Breadcrumbs`, balanced top offset, stable tab bar & zero-shift album/photo spacing).**
- [ ] **Step 8: Run `npm run check:i18n`, `npx tsc --noEmit`, and `tests/seo-ia-pages.spec.ts tests/home-content-social.spec.ts tests/about-composition.spec.ts` and commit `feat(ui): redesign public IA pages with shared PageHeader and page-specific compositions`.**

---

### Task 4: Advanced Branded SEO Refinements (`T4`)

**Files:**
- Modify: `src/lib/seo.ts` (expand `BRAND_ALTERNATE_NAMES` with verified aliases: `"Ihyaa Program"`, `"Ihyaa Youth Initiative"`, `"Ihyaa Morocco"`, `"Ihyaa Youth Organization"`, `"برنامج إحياء"`, `"إحياء الشبابي"`, `"مبادرة إحياء الشبابية"`, `"برنامج إحياء الشبابي بالمغرب"`; refine `Organization` & `WebSite` descriptions for natural AR/EN branded clarity without fabrication)
- Modify: `src/lib/search.ts` (ensure `TRANSLITERATION_SYNONYMS` covers all target Arabic & English brand variations like `"ihyaa morocco"`, `"ihyaa youth initiative"`, `"ihyaa youth organization"`, `"مبادره احياء الشبابيه"`, `"برنامج احياء الشبابي بالمغرب"` so internal search resolves all of them)
- Modify: `locales/ar.json` & `locales/en.json` (`seo.*` titles/descriptions audit — ensure concise, distinct, natural phrasing across `homeTitle`, `homeDesc`, `aboutTitle`, `aboutDesc`, `activitiesTitle`, `activitiesDesc`, `branchesTitle`, `branchesDesc`, `eventsTitle`, `eventsDesc`, `galleryTitle`, `galleryDesc`, `contactTitle`, `contactDesc`)
- Modify: `src/app/about/page.tsx`, `src/app/activities/[slug]/page.tsx`, `src/app/events/[slug]/page.tsx`, `src/app/branches/[slug]/page.tsx` (verify OG metadata images, natural alt text, canonical/hreflang, and internal cross-linking with zero broken links or orphan pages)
- Update/Extend: `tests/seo-foundation.unit.spec.ts` (assert expanded `BRAND_ALTERNATE_NAMES`, AR/EN diacritic & brand alias search expansion)

- [ ] **Step 1: Audit and update `src/lib/seo.ts` (`BRAND_ALTERNATE_NAMES`, `buildOrganizationJsonLd`, `buildWebsiteJsonLd`) strictly using verified project facts.**
- [ ] **Step 2: Expand `src/lib/search.ts` brand alias synonyms & verify diacritic/spelling variant handling.**
- [ ] **Step 3: Audit `locales/ar.json` & `locales/en.json` `seo.*` metadata and page `alt` texts across public routes for uniqueness, clarity, and natural branded relevance.**
- [ ] **Step 4: Add assertions in `tests/seo-foundation.unit.spec.ts` for all target branded aliases & search normalization; run `tests/seo-foundation.unit.spec.ts tests/seo-sitemap-robots-t6.spec.ts tests/search-experience.spec.ts` and commit `feat(seo): strengthen branded Schema.org identity, metadata & AR/EN search aliases`.**

---

### Task 5: Full Verification, Visual Matrix & Regression Suite (`T5`)

**Files:**
- Create: `tests/ui-responsive-stability.spec.ts` (comprehensive verification across `320`, `375`, `430`, `768`, `1024`, `1280`, `1440`, `1920` in `ar` RTL and `en` LTR across public routes: navbar zero overflow, auth button readable size & non-cramping, compact language switcher, hero focal verse vs semantic `h1`, About `group-portrait` image render, breadcrumbs visibility, button stability/no text clipping, and `CLS` check)
- Modify: `tests/accessibility-axe.spec.ts` (include `/events/[slug]` or `/activities/gatherings` if helpful, ensure all public routes pass Axe zero critical/serious in light & dark, AR & EN)
- Update: `.agent/STATE.md` (and clean up any temporary screenshots/traces/reports)

- [ ] **Step 1: Write `tests/ui-responsive-stability.spec.ts` testing all 8 viewports (`320`..`1920`) across `ar` and `en`, navbar layout & Escape key behavior, hero focal verse hierarchy, About image integration, and button sizing/stability.**
- [ ] **Step 2: Run full static checks sequentially:**
  - `npm run check:i18n`
  - `npx tsc --noEmit`
  - `npm run lint`
  - `NODE_OPTIONS="--max-old-space-size=2048" npm run build`
- [ ] **Step 3: Run targeted & regression Playwright suites sequentially against production build:**
  - `tests/navbar-responsive.spec.ts`
  - `tests/ui-responsive-stability.spec.ts`
  - `tests/navbar-auth.spec.ts`
  - `tests/navbar-scroll-behavior.spec.ts`
  - `tests/active-nav-pill.spec.ts`
  - `tests/hero-redesign-matrix.spec.ts`
  - `tests/hero-image-shadow.spec.ts`
  - `tests/reactbits.spec.ts`
  - `tests/about-composition.spec.ts`
  - `tests/home-content-social.spec.ts`
  - `tests/seo-foundation.unit.spec.ts`
  - `tests/seo-ia-pages.spec.ts`
  - `tests/seo-sitemap-robots-t6.spec.ts`
  - `tests/search-experience.spec.ts`
  - `tests/footer-mdx.spec.ts`
  - `tests/accessibility-axe.spec.ts`
- [ ] **Step 4: Run `npm run test:clean`, check `git status` & `git diff` (ensure no test artifacts, screenshots, or secrets committed, and `docs/seo.7z` untouched), update `.agent/STATE.md`, and commit regression tests & final polish.**
