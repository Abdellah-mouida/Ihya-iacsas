import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Compass, GraduationCap, MessageCircle, Users } from "lucide-react";

import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { PageBackground } from "@/components/common/page-background";
import { SmoothImage } from "@/components/common/smooth-image";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { JsonLd } from "@/components/seo/json-ld";
import { Button } from "@/components/ui/button";
import { getActivityBySlug, getActivityCatalog } from "@/lib/public-catalog";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  getLocalizedPath,
  getRequestLocaleState,
  getSiteUrl,
} from "@/lib/seo";
import ar from "../../../../locales/ar.json";
import en from "../../../../locales/en.json";

const ACTIVITY_ICONS = {
  gatherings: Users,
  outings: Compass,
  dialogues: MessageCircle,
  training: GraduationCap,
} as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const [{ slug }, { locale, urlLocale }] = await Promise.all([
    params,
    getRequestLocaleState(),
  ]);
  const activity = getActivityBySlug(slug);
  if (!activity) {
    return buildPageMetadata({
      locale,
      urlLocale,
      path: `/activities/${slug}`,
      title: locale === "ar" ? "النشاط غير موجود" : "Activity Not Found",
      description: locale === "ar" ? "مسار النشاط المطلوب غير متاح." : "The requested activity track was not found.",
      robots: { index: false, follow: false },
    });
  }

  const title =
    locale === "ar"
      ? `${activity.titleAr} — أنشطة إحياء الشبابية`
      : `${activity.titleEn} — Ihyaa Youth Activities`;
  const description = locale === "ar" ? activity.leadAr : activity.leadEn;

  return buildPageMetadata({
    locale,
    urlLocale,
    path: `/activities/${activity.slug}`,
    title,
    description: description.slice(0, 160),
  });
}

export default async function ActivityDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [{ slug }, session, { locale, urlLocale }] = await Promise.all([
    params,
    auth(),
    getRequestLocaleState(),
  ]);
  const activity = getActivityBySlug(slug);
  if (!activity) {
    notFound();
  }

  const dict = locale === "en" ? en : ar;
  const siteUrl = getSiteUrl();
  const basePath = `/activities/${activity.slug}`;
  const localizedPath = getLocalizedPath(basePath, urlLocale);
  const title = locale === "ar" ? activity.titleAr : activity.titleEn;
  const lead = locale === "ar" ? activity.leadAr : activity.leadEn;
  const overview = locale === "ar" ? activity.overviewAr : activity.overviewEn;
  const format = locale === "ar" ? activity.formatAr : activity.formatEn;
  const outcomes = locale === "ar" ? activity.outcomesAr : activity.outcomesEn;
  const highlights = locale === "ar" ? activity.highlightsAr : activity.highlightsEn;
  const audience = locale === "ar" ? activity.audienceAr : activity.audienceEn;
  const alt = locale === "ar" ? activity.imageAltAr : activity.imageAltEn;
  const Icon = ACTIVITY_ICONS[activity.slug];
  const ArrowIcon = locale === "ar" ? ArrowLeft : ArrowRight;
  const others = getActivityCatalog().filter((item) => item.slug !== activity.slug);

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd(
            siteUrl,
            [
              { name: dict.breadcrumbs.home, path: "/" },
              { name: dict.breadcrumbs.activities, path: "/activities" },
              { name: title, path: basePath },
            ],
            urlLocale,
          ),
          buildWebPageJsonLd({
            siteUrl,
            path: localizedPath,
            locale,
            title,
            description: lead,
          }),
        ]}
      />
      <GlassNavbar initialSession={session} />
      <PageBackground variant="content">
        <main className="relative z-10 mx-auto max-w-5xl px-4 pt-28 pb-20 sm:px-6 sm:pt-36">
          <Breadcrumbs
            items={[
              { label: dict.breadcrumbs.activities, href: "/activities" },
              { label: title },
            ]}
          />

          <article className="glass-strong overflow-hidden rounded-3xl border border-border/60 shadow-layered">
            <div className="relative aspect-[16/9] w-full bg-muted/30 sm:aspect-[21/9]">
              <SmoothImage
                src={activity.image}
                alt={alt}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 1024px"
                className="object-cover"
              />
            </div>

            <div className="p-6 sm:p-10">
              <div className="flex flex-wrap items-center gap-3 text-sm font-semibold text-[var(--main)]">
                <span className="grid size-10 place-items-center rounded-xl bg-[var(--main)]/12">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span>{dict.activitiesPage.trackLabel} {activity.num}</span>
                <span className="rounded-full border border-border/60 bg-card/60 px-3 py-0.5 text-xs font-medium text-muted-foreground">
                  {locale === "ar" ? activity.summaryAr : activity.summaryEn}
                </span>
              </div>

              <h1 className="mt-4 font-display text-3xl font-bold leading-snug text-balance sm:text-4xl sm:leading-tight lg:text-5xl lg:leading-tight">
                {title}
              </h1>
              <p className="mt-4 max-w-3xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                {lead}
              </p>

              <div className="mt-6 grid gap-4 rounded-2xl border border-border/60 bg-card/45 p-5 sm:grid-cols-2">
                <div>
                  <h2 className="font-heading text-base font-bold text-foreground">
                    {dict.activitiesPage.overviewTitle}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {overview}
                  </p>
                </div>
                <div>
                  <h2 className="font-heading text-base font-bold text-foreground">
                    {dict.activitiesPage.formatLabel}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-foreground/90">
                    {format}
                  </p>
                  <h3 className="mt-4 font-heading text-sm font-bold text-foreground">
                    {dict.activitiesPage.outcomesTitle}
                  </h3>
                  <ul className="mt-2 space-y-1.5">
                    {outcomes.map((outcome) => (
                      <li key={outcome} className="text-xs leading-relaxed text-muted-foreground">
                        • {outcome}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-8 grid gap-6 md:grid-cols-[1.35fr_1fr]">
                <section className="glass rounded-2xl border border-border/60 p-5 sm:p-6">
                  <h2 className="font-heading text-xl font-bold">
                    {dict.activitiesPage.highlightsTitle}
                  </h2>
                  <ul className="mt-4 space-y-3">
                    {highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[var(--main)]" aria-hidden />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                <aside className="glass flex flex-col justify-between rounded-2xl border border-border/60 p-5 sm:p-6">
                  <div>
                    <h2 className="font-heading text-lg font-bold">
                      {dict.activitiesPage.audienceLabel}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {audience}
                    </p>
                  </div>
                  <div className="mt-6 flex flex-col gap-2.5">
                    <Button asChild size="lg" className="bg-brass-gradient h-11 min-h-11 rounded-full font-semibold text-night">
                      <Link href={getLocalizedPath("/events", urlLocale)} className="whitespace-nowrap">
                        {dict.activitiesPage.browseEvents}
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="lg" className="h-11 min-h-11 rounded-full font-semibold">
                      <Link href={getLocalizedPath("/branches", urlLocale)} className="whitespace-nowrap">
                        {dict.activitiesPage.browseBranches}
                      </Link>
                    </Button>
                    <Button asChild variant="ghost" size="sm" className="h-10 rounded-full font-medium">
                      <Link href={getLocalizedPath("/gallery", urlLocale)} className="whitespace-nowrap">
                        {dict.activitiesPage.browseGallery}
                      </Link>
                    </Button>
                  </div>
                </aside>
              </div>
            </div>
          </article>

          <section className="mt-12">
            <h2 className="font-heading text-2xl font-bold">
              {dict.activitiesPage.relatedLinksTitle}
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {others.map((other) => (
                <Link
                  key={other.slug}
                  href={getLocalizedPath(`/activities/${other.slug}`, urlLocale)}
                  className="glass flex items-center justify-between rounded-2xl border border-border/60 p-4 transition-colors hover:border-brass/50"
                >
                  <div>
                    <p className="font-heading font-bold">
                      {locale === "ar" ? other.titleAr : other.titleEn}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {locale === "ar" ? other.summaryAr : other.summaryEn}
                    </p>
                  </div>
                  <ArrowIcon className="size-4 shrink-0 text-[var(--main)]" aria-hidden />
                </Link>
              ))}
            </div>
          </section>
        </main>
        <Footer />
      </PageBackground>
    </>
  );
}
