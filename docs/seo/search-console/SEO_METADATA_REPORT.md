# SEO Metadata Report — Ihyaa Youth Program

**Canonical Production Origin:** `https://ihyaa.is-cool.dev`  
**Report Scope:** All public indexable routes (Arabic & English) plus non-indexable boundary verification.

---

## 1. Public Indexable Pages (Arabic Default & English `/en`)

| Route | Lang / Dir | SEO Title | Meta Description (Length) | Canonical URL | Hreflang Alternates | JSON-LD Schemas | Indexability |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `/` | `ar` / `rtl` | `Ihyaa Youth Program` | `برنامج إحياء الشبابي مبادرة تربوية في المغرب تجمع الشباب في مجالس إيمانية، دورات تكوينية، وأنشطة هادفة عبر فروع أكادير والرباط ومراكش وطاطا.` (140 chars) | `https://ihyaa.is-cool.dev` | `ar` -> `/` <br>`en` -> `/en` <br>`x-default` -> `/` | `Organization`, `WebSite`, `WebPage`, `BreadcrumbList` | `index, follow` |
| `/en` | `en` / `ltr` | `Ihyaa Youth Program` | `Ihyaa Youth Program unites young people across Morocco for educational gatherings, workshops, outings, and purposeful activities in four cities.` (144 chars) | `https://ihyaa.is-cool.dev/en` | `ar` -> `/` <br>`en` -> `/en` <br>`x-default` -> `/` | `Organization`, `WebSite`, `WebPage`, `BreadcrumbList` | `index, follow` |
| `/events` | `ar` / `rtl` | `الفعاليات والمجالس الشبابية \| برنامج إحياء الشبابي` | `استكشف فعاليات ومجالس برنامج إحياء الشبابي القادمة والسابقة في مدن المغرب، واطلع على مواعيد اللقاءات والورشات المفتوحة للتسجيل والحجز.` (134 chars) | `https://ihyaa.is-cool.dev/events` | `ar` -> `/events` <br>`en` -> `/en/events` <br>`x-default` -> `/events` | `CollectionPage`, `BreadcrumbList`, `Event` (per real DB event) | `index, follow` |
| `/en/events` | `en` / `ltr` | `Events & Youth Gatherings \| Ihyaa Youth Program` | `Explore upcoming and past Ihyaa Youth Program events in Morocco, view schedules for educational gatherings and workshops, and reserve your spot.` (144 chars) | `https://ihyaa.is-cool.dev/en/events` | `ar` -> `/events` <br>`en` -> `/en/events` <br>`x-default` -> `/events` | `CollectionPage`, `BreadcrumbList`, `Event` (per real DB event) | `index, follow` |
| `/gallery` | `ar` / `rtl` | `معرض الصور والألبومات \| برنامج إحياء الشبابي` | `شاهد لحظات برنامج إحياء الشبابي في مختلف مدن المغرب عبر صور اللقاءات التربوية، الورشات التفاعلية، والأنشطة والألبومات الموثقة.` (126 chars) | `https://ihyaa.is-cool.dev/gallery` | `ar` -> `/gallery` <br>`en` -> `/en/gallery` <br>`x-default` -> `/gallery` | `CollectionPage`, `BreadcrumbList`, `ImageGallery` | `index, follow` |
| `/en/gallery` | `en` / `ltr` | `Photo Gallery & Albums \| Ihyaa Youth Program` | `Browse captured moments from Ihyaa Youth Program across Moroccan cities, including educational gatherings, youth workshops, and curated albums.` (143 chars) | `https://ihyaa.is-cool.dev/en/gallery` | `ar` -> `/gallery` <br>`en` -> `/en/gallery` <br>`x-default` -> `/gallery` | `CollectionPage`, `BreadcrumbList`, `ImageGallery` | `index, follow` |
| `/gallery/albums/[slug]` | `ar` / `rtl` | `{album.nameAr} \| برنامج إحياء الشبابي` | Album Arabic description (60–160 chars) or localized fallback (114+ chars) | `https://ihyaa.is-cool.dev/gallery/albums/[slug]` | `ar`, `en`, `x-default` | `CollectionPage`, `BreadcrumbList`, `ImageGallery` | `index, follow` (published) / `404` or `noindex` (draft) |
| `/en/gallery/albums/[slug]` | `en` / `ltr` | `{album.nameEn \|\| album.nameAr} \| Ihyaa Youth Program` | Album English description (60–160 chars) or localized fallback (138+ chars) | `https://ihyaa.is-cool.dev/en/gallery/albums/[slug]` | `ar`, `en`, `x-default` | `CollectionPage`, `BreadcrumbList`, `ImageGallery` | `index, follow` (published) / `404` or `noindex` (draft) |
| `/terms` | `ar` / `rtl` | `شروط الخدمة والاستخدام \| برنامج إحياء الشبابي` | `اطلع على شروط الخدمة والاستخدام المنظمة لمنصة برنامج إحياء الشبابي وحسابات الأعضاء وحجز الفعاليات والمراسلات في مدن المغرب.` (123 chars) | `https://ihyaa.is-cool.dev/terms` | `ar` -> `/terms` <br>`en` -> `/en/terms` <br>`x-default` -> `/terms` | `WebPage`, `BreadcrumbList` | `index, follow` |
| `/en/terms` | `en` / `ltr` | `Terms of Service \| Ihyaa Youth Program` | `Read the Terms of Service governing membership accounts, event reservations, participant conduct, and messaging on the Ihyaa Youth Program platform.` (148 chars) | `https://ihyaa.is-cool.dev/en/terms` | `ar` -> `/terms` <br>`en` -> `/en/terms` <br>`x-default` -> `/terms` | `WebPage`, `BreadcrumbList` | `index, follow` |
| `/privacy` | `ar` / `rtl` | `سياسة الخصوصية وحماية البيانات \| برنامج إحياء الشبابي` | `تعرف على سياسة الخصوصية وحماية البيانات الشخصية في منصة برنامج إحياء الشبابي، وكيفية معالجة معلومات الحضور والمحادثات بأمان.` (124 chars) | `https://ihyaa.is-cool.dev/privacy` | `ar` -> `/privacy` <br>`en` -> `/en/privacy` <br>`x-default` -> `/privacy` | `WebPage`, `BreadcrumbList` | `index, follow` |
| `/en/privacy` | `en` / `ltr` | `Privacy Policy \| Ihyaa Youth Program` | `Learn how Ihyaa Youth Program collects, protects, and processes personal account details, event registrations, and private messages securely.` (141 chars) | `https://ihyaa.is-cool.dev/en/privacy` | `ar` -> `/privacy` <br>`en` -> `/en/privacy` <br>`x-default` -> `/privacy` | `WebPage`, `BreadcrumbList` | `index, follow` |
| `/about`, `/en/about` | `ar`/`en` | `عن برنامج إحياء الشبابي` / `About Ihyaa Youth Program` | Localized mission & four-pillar overview | `https://ihyaa.is-cool.dev/about` (`& /en/about`) | `ar`, `en`, `x-default` | `AboutPage`, `BreadcrumbList` | `index, follow` |
| `/activities`, `/activities/[slug]` (+ `/en`) | `ar`/`en` | Activity hub & pillar pages (`gatherings`, `outings`, `dialogues`, `training`) | Localized pillar descriptions & highlights | `https://ihyaa.is-cool.dev/activities*` | `ar`, `en`, `x-default` | `CollectionPage`/`WebPage`, `BreadcrumbList` | `index, follow` |
| `/events/[slug]`, `/en/events/[slug]` | `ar`/`en` | Dynamic DB event title | Event description & location summary | `https://ihyaa.is-cool.dev/events/[slug]` | `ar`, `en`, `x-default` | `Event`, `WebPage`, `BreadcrumbList` | `index, follow` |
| `/branches`, `/en/branches` | `ar`/`en` | Branches directory & Moroccan region hub | Active branch directory & interactive Morocco map | `https://ihyaa.is-cool.dev/branches*` | `ar`, `en`, `x-default` | `CollectionPage`, `BreadcrumbList` | `index, follow` |
| `/branches/[slug]`, `/en/branches/[slug]` | `ar`/`en` | City branch detail page | Active branch region/coordinates & local events | `https://ihyaa.is-cool.dev/branches/[slug]` | `ar`, `en`, `x-default` (when indexable) | `WebPage`, `Place`, `BreadcrumbList` | `index, follow` only when branch has city events; otherwise `noindex, follow` (excluded from `sitemap.xml`) |
| `/llms.txt`, `/llms-full.txt` | `en`/`ar` | Plain-text Markdown LLM discovery | Factual program, pillar, branch, event & album summaries | `https://ihyaa.is-cool.dev/llms*.txt` | N/A | N/A | Allowed for official search & AI retrieval crawlers |
| `/contact`, `/en/contact` | `ar`/`en` | `تواصل معنا` / `Contact Ihyaa` | Contact form, phone, and official socials | `https://ihyaa.is-cool.dev/contact` | `ar`, `en`, `x-default` | `ContactPage`, `BreadcrumbList` | `index, follow` |

---

## 2. Redirects & Non-Indexable Routes

| Route | Behavior / Robots Policy |
| :--- | :--- |
| `/ar`, `/ar/events`, `/ar/gallery`, `/ar/gallery/albums/[slug]`, `/ar/terms`, `/ar/privacy` | `308` permanent redirect to unprefixed Arabic canonical (`/`, `/events`, etc.) |
| `https://ihya-iacsas.vercel.app/*` (Production) | `308` permanent redirect to `https://ihyaa.is-cool.dev/*` |
| `/search`, `/en/search` | `robots: noindex, follow`, disallowed in `robots.txt`, excluded from `sitemap.xml` |
| `/login`, `/signup` | `robots: noindex, follow` (no `hreflang`, excluded from `sitemap.xml`) |
| `/forgot-password`, `/verify-email`, `/change-password`, `/403`, `/forbidden` | `robots: noindex, nofollow`, disallowed in `robots.txt` |
| `/book`, `/events/[slug]/book`, `/events/majlis-ihyaa/book` | `robots: noindex, nofollow`, auth-redirected, disallowed in `robots.txt` |
| `/profile`, `/settings`, `/onboarding`, `/notifications`, `/chat`, `/chat/invite/[token]`, `/messages`, `/u/[id]` | `robots: noindex, nofollow`, auth-gated, disallowed in `robots.txt` |
| `/admin/*` | `robots: noindex, nofollow`, `ADMIN`/`MODERATOR` RBAC, disallowed in `robots.txt` |
