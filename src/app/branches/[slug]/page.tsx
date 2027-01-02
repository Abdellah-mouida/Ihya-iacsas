import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, CalendarDays, Compass, MapPin } from "lucide-react";

import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { PageBackground } from "@/components/common/page-background";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { JsonLd } from "@/components/seo/json-ld";
import { Button } from "@/components/ui/button";
import { BranchGallerySection } from "@/components/sections/branch-gallery";
import { BRANCH_GALLERY_PREVIEW_LIMIT } from "@/lib/branch-gallery";
import {
  getPublicBranchBySlug,
  getPublicBranchGalleryPhotos,
} from "@/lib/branches/public-data";
import {
  doesEventMatchBranch,
  getActivityCatalog,
  getBranchGeoNames,
} from "@/lib/public-catalog";
import { getCachedPublicEventsSummary } from "@/lib/public-home-data";
import {
  buildBranchPlaceJsonLd,
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  getLocalizedPath,
  getRequestLocaleState,
  getSeoCopy,
  getSiteUrl,
} from "@/lib/seo";
import ar from "../../../../locales/ar.json";
import en from "../../../../locales/en.json";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const [{ slug }, { locale, urlLocale }, allEvents] = await Promise.all([
    params,
    getRequestLocaleState(),
    getCachedPublicEventsSummary().catch(() => []),
  ]);
  const branch = await getPublicBranchBySlug(slug).catch(() => null);
  if (!branch) {
    return buildPageMetadata({
      locale,
      urlLocale,
      path: `/branches/${slug}`,
      title: locale === "ar" ? "الفرع غير موجود" : "Branch Not Found",
      description:
        locale === "ar"
          ? "الفرع المطلوب غير متاح."
          : "The requested branch could not be found.",
      robots: { index: false, follow: false },
    });
  }

  const branchGallery = await getPublicBranchGalleryPhotos(branch.id, {
    limit: 1,
  }).catch(() => ({ photos: [], total: 0 }));

  const geo = getBranchGeoNames(branch);
  const name = locale === "ar" ? branch.nameAr : branch.nameEn || branch.nameAr;
  const region = locale === "ar" ? geo.regionAr : geo.regionEn;
  const copy = getSeoCopy(locale);
  const title =
    locale === "ar"
      ? `فرع ${name} — فروع برنامج إحياء`
      : `${name} Branch — Ihyaa Morocco`;
  const description = copy.branchDetailDesc
    .replace("{name}", name)
    .replace("{region}", region);

  const hasCityEvents = allEvents.some((ev) => doesEventMatchBranch(ev.location, branch));
  const hasBranchPhotos = branchGallery.total > 0;
  const isIndexable = hasCityEvents || hasBranchPhotos;
  return buildPageMetadata({
    locale,
    urlLocale,
    path: `/branches/${branch.slug}`,
    title,
    description: description.slice(0, 160),
    robots: isIndexable ? { index: true, follow: true } : { index: false, follow: true },
  });
}

export default async function BranchDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [{ slug }, session, { locale, urlLocale }, allEvents] = await Promise.all([
    params,
    auth(),
    getRequestLocaleState(),
    getCachedPublicEventsSummary().catch(() => []),
  ]);

  const branch = await getPublicBranchBySlug(slug).catch(() => null);
  if (!branch) {
    notFound();
  }

  const branchGallery = await getPublicBranchGalleryPhotos(branch.id, {
    limit: BRANCH_GALLERY_PREVIEW_LIMIT,
  }).catch(() => ({ photos: [], total: 0 }));

  const dict = locale === "en" ? en : ar;
  const geo = getBranchGeoNames(branch);
  const name = locale === "ar" ? branch.nameAr : branch.nameEn || branch.nameAr;
  const regionName = locale === "ar" ? geo.regionAr : geo.regionEn;
  const provinceName = locale === "ar" ? geo.provinceAr : geo.provinceEn;
  const siteUrl = getSiteUrl();
  const basePath = `/branches/${branch.slug}`;
  const localizedPath = getLocalizedPath(basePath, urlLocale);
  const title =
    locale === "ar"
      ? `فرع ${name} — برنامج إحياء الشبابي`
      : `${name} Branch — Ihyaa Youth Program`;
  const description = dict.seo.branchDetailDesc
    .replace("{name}", name)
    .replace("{region}", regionName);

  const matchingEvents = allEvents.filter((ev) =>
    doesEventMatchBranch(ev.location, branch),
  );
  const activities = getActivityCatalog();
  const BackIcon = locale === "ar" ? ArrowRight : ArrowLeft;
  const ArrowIcon = locale === "ar" ? ArrowLeft : ArrowRight;

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd(
            siteUrl,
            [
              { name: dict.breadcrumbs.home, path: "/" },
              { name: dict.breadcrumbs.branches, path: "/branches" },
              { name, path: basePath },
            ],
            urlLocale,
          ),
          buildWebPageJsonLd({
            siteUrl,
            path: localizedPath,
            locale,
            title,
            description,
          }),
          buildBranchPlaceJsonLd({
            siteUrl,
            locale,
            urlLocale,
            branch,
            regionName,
          }),
          ...(branchGallery.photos.length > 0
            ? [
                {
                  "@context": "https://schema.org",
                  "@type": "ImageGallery",
                  name: dict.branchesPage.galleryHeading.replace("{name}", name),
                  description: dict.branchesPage.galleryLead.replace("{name}", name),
                  inLanguage: locale === "ar" ? "ar-MA" : "en-US",
                  url: `${siteUrl}${getLocalizedPath(`${basePath}/gallery`, urlLocale)}`,
                  numberOfItems: branchGallery.total,
                  image: branchGallery.photos.slice(0, 6).map((p) => ({
                    "@type": "ImageObject",
                    contentUrl: p.imageUrl.startsWith("http")
                      ? p.imageUrl
                      : `${siteUrl}${p.imageUrl}`,
                    caption:
                      (locale === "ar"
                        ? p.captionAr || p.captionEn || p.titleAr
                        : p.captionEn || p.captionAr || p.titleEn) || name,
                  })),
                },
              ]
            : []),
        ]}
      />
      <GlassNavbar initialSession={session} />
      <PageBackground variant="content">
        <main className="relative z-10 mx-auto max-w-5xl px-4 pt-28 pb-20 sm:px-6 sm:pt-36">
          <Breadcrumbs
            items={[
              { label: dict.breadcrumbs.branches, href: "/branches" },
              { label: name },
            ]}
          />

          <div className="mb-6">
            <Link
              href={getLocalizedPath("/branches", urlLocale)}
              className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <BackIcon className="size-4" aria-hidden />
              <span>{dict.branchesPage.backToBranches}</span>
            </Link>
          </div>

          <section className="glass-strong rounded-3xl border border-border/60 p-6 shadow-layered sm:p-10">
            <div className="inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-xs font-semibold text-foreground">
              <MapPin className="size-3.5 text-brass" aria-hidden />
              <span>{regionName}</span>
            </div>
            <h1 className="mt-4 font-display text-3xl font-bold leading-snug sm:text-4xl sm:leading-tight lg:text-5xl lg:leading-tight">
              {title}
            </h1>
            <p className="mt-4 max-w-3xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              {description}
            </p>

            <dl className="mt-8 grid gap-4 rounded-2xl border border-border/60 bg-card/50 p-5 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">{dict.branchesPage.regionLabel}</dt>
                <dd className="mt-1 font-semibold">{regionName}</dd>
              </div>
              {provinceName ? (
                <div>
                  <dt className="text-xs text-muted-foreground">{dict.branchesPage.provinceLabel}</dt>
                  <dd className="mt-1 font-semibold">{provinceName}</dd>
                </div>
              ) : null}
              <div>
                <dt className="text-xs text-muted-foreground">{dict.branchesPage.coordinatesLabel}</dt>
                <dd className="mt-1 font-mono text-sm" dir="ltr">
                  {branch.latitude.toFixed(4)}, {branch.longitude.toFixed(4)}
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="bg-brass-gradient h-11 min-h-11 shrink-0 whitespace-nowrap rounded-full px-6 font-semibold text-night">
                <Link href={getLocalizedPath("/events", urlLocale)}>
                  {dict.branchesPage.exploreEvents}
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="h-11 min-h-11 shrink-0 whitespace-nowrap rounded-full px-6 font-semibold">
                <Link href={getLocalizedPath("/contact", urlLocale)}>
                  {dict.branchesPage.contactBranch}
                </Link>
              </Button>
            </div>
          </section>

          <section className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="glass rounded-3xl border border-border/60 p-6">
              <h2 className="flex items-center gap-2 font-heading text-xl font-bold">
                <CalendarDays className="size-5 text-brass" aria-hidden />
                <span>{dict.branchesPage.upcomingInBranch}</span>
              </h2>
              {matchingEvents.length > 0 ? (
                <ul className="mt-4 space-y-3">
                  {matchingEvents.map((ev) => (
                    <li key={ev.id}>
                      <Link
                        href={getLocalizedPath(`/events/${ev.slug || ev.id}`, urlLocale)}
                        className="flex items-center justify-between rounded-2xl border border-border/60 bg-card/50 p-4 transition-colors hover:border-brass/50"
                      >
                        <div>
                          <p className="font-semibold">
                            {locale === "ar" ? ev.titleAr : ev.titleEn || ev.titleAr}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {new Date(ev.date).toLocaleDateString(
                              locale === "ar" ? "ar-MA" : "en-US",
                              { year: "numeric", month: "long", day: "numeric" },
                            )}
                          </p>
                        </div>
                        <ArrowIcon className="size-4 shrink-0 text-[var(--main)]" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-4 space-y-3">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {dict.branchesPage.noEventsInBranch}
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground/90">
                    {dict.branchesPage.hubHint}
                  </p>
                </div>
              )}
            </div>

            <div className="glass rounded-3xl border border-border/60 p-6">
              <h2 className="flex items-center gap-2 font-heading text-xl font-bold">
                <Compass className="size-5 text-[var(--main)]" aria-hidden />
                <span>{dict.branchesPage.activitiesInBranch}</span>
              </h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {activities.map((act) => (
                  <Link
                    key={act.slug}
                    href={getLocalizedPath(`/activities/${act.slug}`, urlLocale)}
                    className="rounded-2xl border border-border/60 bg-card/50 p-3.5 transition-colors hover:border-brass/50"
                  >
                    <p className="font-heading text-sm font-bold">
                      {locale === "ar" ? act.titleAr : act.titleEn}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {locale === "ar" ? act.summaryAr : act.summaryEn}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          </section>

          <BranchGallerySection
            branchName={name}
            branchGalleryHref={getLocalizedPath(`${basePath}/gallery`, urlLocale)}
            initialPhotos={branchGallery.photos}
            totalCount={branchGallery.total}
          />
        </main>
        <Footer />
      </PageBackground>
    </>
  );
}
