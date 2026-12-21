# Ihyaa Youth Program — International Arabic & English Keyword Strategy

**Date:** 2026-12-05  
**Target Domain:** `https://ihyaa.is-cool.dev`  
**Languages:** Arabic (`ar`, primary / RTL) & English (`en`, international / LTR)

---

## 1. Research Methodology & Honest Scope

### Sources Checked
- **Codebase & Live Content Inventory:** `locales/ar.json`, `locales/en.json`, live `/api/v1/branches` (active branches in Agadir, Rabat, Tata, Marrakech), `/events`, `/gallery`, `/terms`, and `/privacy`.
- **Live Google Autocomplete (`suggestqueries.google.com`, `hl=ar` & `hl=en`, checked 2026-12-05):**
  - Arabic queries observed: `برنامج إحياء` (surfaces religious-night queries such as `برنامج إحياء ليلة القدر`), `إحياء` (collides heavily with `إحياء علوم الدين` and Moroccan school textbook `إحياء التربية الإسلامية`), `مبادرات شبابية` -> `مبادرات شبابية هادفة` / `مبادرات شبابية مجتمعية`, `أنشطة شبابية` -> `انشطة وفعاليات شبابية`, `مجالس تربوية`.
  - English queries observed: `Ihyaa` (`ihyaa meaning`, `ihyaa academy`, `ihyaa projects`), `youth programs Morocco` (`youth programs morocco`, `youth training programs`), `Islamic youth` (`islamic youth centre`, `islamic youth festival`), `Moroccan youth`.
- **Important Data Caveat:** Google Keyword Planner / Ahrefs / Semrush APIs and Search Console historical impressions were **not** available during this session. Therefore, **no search volumes, keyword difficulty scores, ranking positions, or traffic estimates are fabricated**. Every priority classification below is a **qualitative estimate** based on search intent alignment, brand disambiguation need, and real Ihyaa content.

---

## 2. Strategic Positioning & Cannibalization Rules

1. **Brand Disambiguation (High Priority, Qualitative):** Because `"إحياء"` / `"Ihyaa"` alone is ambiguous in Arabic and English search results, titles and copy must pair the brand with `"برنامج إحياء الشبابي"` / `"برنامج إحياء المغرب"` (Arabic) and `"Ihyaa Youth Program"` / `"Ihyaa Morocco"` (English).
2. **Strict Intent Separation (Zero Cannibalization):**
   - `/` & `/en` -> Brand identity (`برنامج إحياء الشبابي في المغرب` / `Ihyaa Youth Program in Morocco`), mission ("reviving Islamic values", youth gatherings, outings, dialogues, training), and Moroccan city branches overview (`أكادير، الرباط، مراكش، طاطا`).
   - `/about` & `/en/about` -> Organizational overview, mission, four pillars, and national presence.
   - `/activities`, `/activities/[slug]` (& `/en/...`) -> Dedicated pillar pages (`gatherings`, `outings`, `dialogues`, `training`).
   - `/events`, `/events/[slug]` (& `/en/...`) -> Transactional / schedule intent: upcoming and past events, youth meetings, workshops, reservations, and individual `Event` schema detail pages.
   - `/gallery`, `/gallery/albums/[slug]` (& `/en/...`) -> Visual discovery intent: photo archive & curated albums across Morocco.
   - `/branches`, `/branches/[slug]` (& `/en/...`) -> Moroccan city & regional branch hubs (`Agadir`, `Rabat`, `Tata`, `Marrakech`, etc.) with live matching events.
   - `/contact` & `/en/contact` -> Public contact form, phone (`0615789337`), and official social links.
   - `/terms` & `/en/terms`, `/privacy` & `/en/privacy` -> Branded legal & trust compliance intent only (never compete with program/event keywords).
   - `/search` & `/en/search` -> Internal search (`noindex, follow`, excluded from sitemap).
3. **Content Fidelity Guardrail:** We do **not** target unrelated commercial keywords, fabricated city landing pages, or terms absent from Ihyaa's real offerings. Also note existing UI copy constraint on `/` (`tests/home-content-social.spec.ts` asserts homepage body copy avoids `"community"` / `"جمعية"`).

---

## 3. Page-by-Page Keyword Mapping

### 3.1 Homepage (`/` [Arabic] & `/en` [English])

- **Search Intent:** Navigational (brand discovery) + Informational (what Ihyaa Youth Program is, values, activities, Moroccan city branches).
- **Qualitative Opportunity Tier:** High (primary brand & topical anchor).
- **Arabic Keywords:**
  - **Primary:** `برنامج إحياء الشبابي`
  - **Secondary:** `مبادرة إحياء الشبابية المغرب`, `مبادرات شبابية هادفة`, `مجالس تربوية للشباب`, `فروع برنامج إحياء في المغرب` (`أكادير`, `الرباط`, `مراكش`, `طاطا`)
- **English Keywords:**
  - **Primary:** `Ihyaa Youth Program`
  - **Secondary:** `youth programs Morocco`, `Moroccan youth initiative`, `Islamic youth gatherings Morocco`, `youth workshops and training Morocco`
- **Recommended Titles:**
  - **AR:** `برنامج إحياء الشبابي في المغرب | لقاءات وأنشطة شبابية`
  - **EN:** `Ihyaa Youth Program in Morocco | Youth Gatherings & Activities`
- **Recommended Meta Descriptions (115–160 chars):**
  - **AR (140 chars):** `برنامج إحياء الشبابي مبادرة تربوية في المغرب تجمع الشباب في لقاءات ومجالس، دورات تكوينية، وأنشطة هادفة عبر فروع أكادير والرباط ومراكش وطاطا.`
  - **EN (142 chars):** `Ihyaa Youth Program unites young people across Morocco for educational gatherings, workshops, outings, and purposeful activities in four cities.`
- **Content & Internal Linking Notes:**
  - Homepage `<h1>` displays `برنامج إحياء الشبابي في المغرب` (AR) / `Ihyaa Youth Program in Morocco` (EN); the supporting Quranic verse renders once as non-heading copy.
  - Ensure server-rendered `Home` includes structured JSON-LD `Organization` (`alternateName`, `sameAs`, `areaServed`), `WebSite` (with `SearchAction` pointing to `/search`), `WebPage`, and `BreadcrumbList`.
  - Link clearly from Hero/Navbar/Footer to `/about`, `/activities`, `/events`, `/gallery`, `/branches`, and `/contact`, and keep branch names crawlable in HTML.

### 3.2 Events Directory (`/events` [Arabic] & `/en/events` [English])

- **Search Intent:** Transactional / Schedule Discovery (upcoming gatherings, booking availability, past events archive).
- **Qualitative Opportunity Tier:** High (main conversion & regional activity entry point).
- **Arabic Keywords:**
  - **Primary:** `فعاليات برنامج إحياء الشبابي`
  - **Secondary:** `لقاءات شبابية في المغرب`, `أنشطة وفعاليات شبابية`, `ورشات تكوينية للشباب`, `حجز مجالس إحياء`
- **English Keywords:**
  - **Primary:** `Ihyaa Youth Program events`
  - **Secondary:** `youth events Morocco`, `Moroccan youth workshops`, `Islamic youth gatherings Morocco`, `upcoming youth activities Morocco`
- **Recommended Titles (formatted with brand suffix):**
  - **AR:** `الفعاليات والمجالس الشبابية | برنامج إحياء الشبابي`
  - **EN:** `Events & Youth Gatherings | Ihyaa Youth Program`
- **Recommended Meta Descriptions (115–160 chars):**
  - **AR:** `استكشف فعاليات ومجالس برنامج إحياء الشبابي القادمة والسابقة في مدن المغرب، واطلع على مواعيد اللقاءات والورشات المفتوحة للتسجيل والحجز.`
  - **EN:** `Explore upcoming and past Ihyaa Youth Program events in Morocco, view schedules for educational gatherings and workshops, and reserve your spot.`
- **Content & Internal Linking Notes:**
  - Hydrate `EventsClientView`, `EventsHeader`, `OpenEvents`, and `PastEvents` with initial server-side `getCachedPublicEventsSummary()` data so crawlers read real event titles, dates, and cities directly in initial SSR HTML rather than empty client loading states.

### 3.3 Photo Gallery & Albums (`/gallery` [Arabic] & `/en/gallery` [English])

- **Search Intent:** Visual / Informational Discovery (real moments from past gatherings, sports outings, spiritual retreats, curated albums).
- **Qualitative Opportunity Tier:** Medium (brand trust & image search visibility).
- **Arabic Keywords:**
  - **Primary:** `معرض صور برنامج إحياء`
  - **Secondary:** `صور فعاليات إحياء الشبابي`, `ألبومات لقاءات الشباب المغرب`, `أنشطة شبابية بالصور`
- **English Keywords:**
  - **Primary:** `Ihyaa Youth Program photo gallery`
  - **Secondary:** `Moroccan youth event photos`, `Ihyaa albums`, `youth activities gallery Morocco`
- **Recommended Titles:**
  - **AR:** `معرض الصور والألبومات | برنامج إحياء الشبابي`
  - **EN:** `Photo Gallery & Albums | Ihyaa Youth Program`
- **Recommended Meta Descriptions (115–160 chars):**
  - **AR:** `شاهد لحظات برنامج إحياء الشبابي في مختلف مدن المغرب عبر صور اللقاءات التربوية، الورشات التفاعلية، والأنشطة والألبومات الموثقة.`
  - **EN:** `Browse captured moments from Ihyaa Youth Program across Moroccan cities, including educational gatherings, youth workshops, and curated albums.`
- **Content & Internal Linking Notes:**
  - Ensure all gallery images carry descriptive `alt` attributes (`captionAr`/`captionEn` with clean localized fallbacks) and emit `ImageGallery` + `ImageObject` + `CollectionPage` JSON-LD.

### 3.4 Individual Album Pages (`/gallery/albums/[slug]` [Arabic] & `/en/gallery/albums/[slug]` [English])

- **Search Intent:** Specific event/branch album lookup & image search.
- **Qualitative Opportunity Tier:** Medium-Low (long-tail visual queries).
- **Arabic & English Keywords:** `{Album Name} — ألبوم صور برنامج إحياء` / `{Album Name} — Ihyaa Photo Album`.
- **Recommended Titles & Descriptions:**
  - Use actual album name (`nameAr` / `nameEn`) + brand suffix; normalize album descriptions cleanly up to 160 chars instead of dropping valid `<120` char album descriptions.
  - Only published albums are indexed and included in `sitemap.xml`; draft albums return `404` for crawlers (`noindex, nofollow` for admins).

### 3.5 Terms of Service & Privacy Policy (`/terms`, `/en/terms`, `/privacy`, `/en/privacy`)

- **Search Intent:** Branded trust, legal transparency, data protection & platform guidelines.
- **Qualitative Opportunity Tier:** Low (essential trust signals, not organic growth targets).
- **Keywords:** `شروط استخدام برنامج إحياء`, `سياسة خصوصية برنامج إحياء` / `Ihyaa Youth Program Terms of Service`, `Ihyaa Youth Program Privacy Policy`.
- **Notes:** Keep unique, concise legal titles and descriptions (115–160 chars) with `WebPage` + `BreadcrumbList` JSON-LD and link back to `/` (`/en`) and `/events` (`/en/events`).

### 3.6 Public IA Hubs (`/about`, `/activities`, `/activities/[slug]`, `/branches`, `/branches/[slug]`, `/contact`)

- **Search Intent:** Organizational mission, program pillar discovery, local branch lookup across Morocco, and direct contact.
- **Notes:** Every hub and detail route renders bilingual metadata, reciprocal `hreflang` (`ar`, `en`, `x-default`), `BreadcrumbList` + page JSON-LD (`AboutPage`, `CollectionPage`, `Place`, `ContactPage`, and `Event` on `/events/[slug]`), and returns real HTTP `404` for unknown or inactive records.

---

## 4. Non-Indexable & Private Routes (Zero Keyword Targeting)

`/search`, `/en/search`, `/login`, `/signup` (`noindex, follow`) and `/forgot-password`, `/verify-email`, `/change-password`, `/book`, `/events/*/book`, `/profile`, `/settings`, `/onboarding`, `/notifications`, `/chat`, `/messages`, `/u/*`, `/admin/*`, `/api/*` (`noindex, nofollow`, disallowed in `robots.txt`, excluded from `sitemap.xml`) deliberately avoid SEO keyword optimization to protect user privacy and prevent thin/auth-wall indexing.
