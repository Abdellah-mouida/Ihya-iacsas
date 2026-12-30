import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Compass, GraduationCap, MapPin, MessageCircle, Users } from "lucide-react";

import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { OrnamentDivider } from "@/components/common/ornament-divider";
import { PageBackground } from "@/components/common/page-background";
import { SmoothImage } from "@/components/common/smooth-image";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { JsonLd } from "@/components/seo/json-ld";
import { Button } from "@/components/ui/button";
import { getPublicBranchesWithSlugs } from "@/lib/branches/public-data";
import { IMAGES } from "@/lib/content";
import { getActivityCatalog } from "@/lib/public-catalog";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  getLocalizedPath,
  getRequestLocaleState,
  getSeoCopy,
  getSiteUrl,
} from "@/lib/seo";
import ar from "../../../locales/ar.json";
import en from "../../../locales/en.json";

const ACTIVITY_ICONS = {
  gatherings: Users,
  outings: Compass,
  dialogues: MessageCircle,
  training: GraduationCap,
} as const;

export async function generateMetadata(): Promise<Metadata> {
  const { locale, urlLocale } = await getRequestLocaleState();
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    urlLocale,
    path: "/about",
    title: copy.aboutTitle,
    description: copy.aboutDesc,
  });
}

export default async function AboutPage() {
  const [session, { locale, urlLocale }, branches] = await Promise.all([
    auth(),
    getRequestLocaleState(),
    getPublicBranchesWithSlugs().catch(() => []),
  ]);

  const dict = locale === "en" ? en : ar;
  const copy = getSeoCopy(locale);
  const siteUrl = getSiteUrl();
  const localizedPath = getLocalizedPath("/about", urlLocale);
  const activities = getActivityCatalog();
  const ArrowIcon = locale === "ar" ? ArrowLeft : ArrowRight;

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd(
            siteUrl,
            [
              { name: dict.breadcrumbs.home, path: "/" },
              { name: dict.breadcrumbs.about, path: "/about" },
            ],
            urlLocale,
          ),
          buildWebPageJsonLd({
            siteUrl,
            path: localizedPath,
            locale,
            title: copy.aboutTitle,
            description: copy.aboutDesc,
            type: "AboutPage",
          }),
        ]}
      />
      <GlassNavbar initialSession={session} />
      <PageBackground variant="content">
        <main className="relative z-10 mx-auto max-w-6xl px-4 pt-28 pb-20 sm:px-6 sm:pt-36">
          <Breadcrumbs items={[{ label: dict.breadcrumbs.about }]} />

          {/* Editorial Hero reusing homepage group portrait meaningfully */}
          <section className="glass-strong relative isolate overflow-hidden rounded-3xl border border-border/60 p-6 shadow-layered sm:p-10">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 end-10 z-[1] h-64 w-80 rounded-full bg-[radial-gradient(ellipse_at_center,color-mix(in_oklch,var(--main)_16%,transparent)_0%,transparent_72%)] blur-2xl"
            />
            <div className="relative z-10 grid items-center gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10">
              <div className="flex flex-col items-start gap-4 text-start">
                <span className="inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-xs font-semibold tracking-wide text-foreground">
                  <span className="size-1.5 shrink-0 rounded-full bg-brass" aria-hidden="true" />
                  <span>{dict.aboutPage.kicker}</span>
                </span>
                <h1 className="font-display text-3xl font-bold leading-snug text-balance sm:text-4xl sm:leading-tight lg:text-5xl lg:leading-tight">
                  {dict.aboutPage.title}
                </h1>
                <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
                  {dict.aboutPage.lead}
                </p>
                <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                  {dict.aboutPage.historyLead}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <Button
                    asChild
                    size="lg"
                    className="bg-brass-gradient h-11 min-h-11 rounded-full px-6 font-semibold text-night shadow-sm hover:opacity-95"
                  >
                    <Link href={getLocalizedPath("/events", urlLocale)} className="whitespace-nowrap">
                      {dict.aboutPage.viewEvents}
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    size="lg"
                    className="h-11 min-h-11 rounded-full px-6 font-semibold"
                  >
                    <Link href={getLocalizedPath("/contact", urlLocale)} className="whitespace-nowrap">
                      {dict.aboutPage.contactCta}
                    </Link>
                  </Button>
                </div>
              </div>

              <figure className="relative flex flex-col gap-3">
                <div
                  data-testid="about-group-portrait"
                  className="relative isolate aspect-[4096/3032] w-full overflow-hidden rounded-2xl border border-brass/30 bg-card/40 shadow-layered"
                >
                  <SmoothImage
                    src={IMAGES.groupPortraitHero}
                    alt={dict.hero.photoAlt}
                    fill
                    priority
                    sizes="(max-width: 1023px) calc(100vw - 3rem), 520px"
                    className="object-cover object-center"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background/70 via-transparent to-transparent"
                  />
                  <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-xl border border-border/50 bg-background/80 px-3 py-2 text-xs font-semibold text-foreground backdrop-blur-md">
                    <span>{dict.aboutPage.programAnchor}</span>
                    <span className="size-2 shrink-0 rounded-full bg-brass" aria-hidden="true" />
                  </div>
                </div>
                <figcaption className="text-center text-xs leading-relaxed text-muted-foreground sm:text-start">
                  {dict.aboutPage.photoCaption}
                </figcaption>
              </figure>
            </div>
          </section>

          {/* Mission + Morocco Branches Footprint */}
          <section aria-labelledby="mission-heading" className="mt-10 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <article className="glass relative isolate overflow-hidden rounded-3xl border border-border/60 p-6 shadow-layered sm:p-8">
              <span className="text-xs font-semibold tracking-wide text-[var(--main)]">
                {dict.aboutPage.missionKicker}
              </span>
              <h2 id="mission-heading" className="mt-2 font-heading text-2xl font-bold sm:text-3xl">
                {dict.aboutPage.missionTitle}
              </h2>
              <OrnamentDivider compact className="my-4 justify-start" />
              <p className="leading-relaxed text-muted-foreground">
                {dict.aboutPage.missionBody}
              </p>
              <p
                lang={locale}
                dir={locale === "ar" ? "rtl" : "ltr"}
                className={`mt-4 rounded-2xl border border-brass/25 bg-brass/8 px-4 py-3 text-foreground/90 ${
                  locale === "ar" ? "font-quran text-xl leading-[2]" : "text-sm font-medium"
                }`}
              >
                {dict.hero.title}
              </p>
            </article>

            <article className="glass rounded-3xl border border-border/60 p-6 shadow-layered sm:p-8">
              <span className="text-xs font-semibold tracking-wide text-primary dark:text-brass">
                {dict.branchesPage.kicker}
              </span>
              <h2 className="mt-2 font-heading text-2xl font-bold sm:text-3xl">
                {dict.branches.title}
              </h2>
              <OrnamentDivider compact className="my-4 justify-start" />
              <p className="leading-relaxed text-muted-foreground">
                {dict.aboutPage.branchesSummary.replace(
                  "{count}",
                  new Intl.NumberFormat(locale).format(branches.length),
                )}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {branches.slice(0, 6).map((branch) => (
                  <Link
                    key={branch.id}
                    href={getLocalizedPath(`/branches/${branch.slug}`, urlLocale)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card/60 px-3.5 py-1.5 text-sm font-medium transition-colors hover:border-brass/50 hover:text-[var(--main)]"
                  >
                    <MapPin className="size-3.5 text-brass" aria-hidden />
                    <span>{locale === "ar" ? branch.nameAr : branch.nameEn || branch.nameAr}</span>
                  </Link>
                ))}
              </div>
              <div className="mt-5">
                <Link
                  href={getLocalizedPath("/branches", urlLocale)}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--main)] underline-offset-4 hover:underline"
                >
                  <span>{dict.aboutPage.viewAllBranches}</span>
                  <ArrowIcon className="size-4" aria-hidden />
                </Link>
              </div>
            </article>
          </section>

          {/* Approach & Methodology (distinct from homepage) */}
          <section aria-labelledby="approach-heading" className="mt-10">
            <h2 id="approach-heading" className="mb-5 font-heading text-2xl font-bold sm:text-3xl">
              {dict.aboutPage.approachTitle}
            </h2>
            <div className="grid gap-5 md:grid-cols-3">
              {dict.aboutPage.approachItems.map((item, index) => (
                <article
                  key={item.title}
                  className="glass flex flex-col justify-between rounded-3xl border border-border/60 p-6 shadow-layered"
                >
                  <div>
                    <span className="font-mono text-xs font-bold text-primary dark:text-brass">
                      0{index + 1}
                    </span>
                    <h3 className="mt-2 font-heading text-lg font-bold">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {item.body}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Four Activity Pillars */}
          <section aria-labelledby="pillars-heading" className="mt-14">
            <div className="mb-8 text-center">
              <h2 id="pillars-heading" className="font-heading text-3xl font-bold sm:text-4xl">
                {dict.aboutPage.pillarsTitle}
              </h2>
              <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
                {dict.aboutPage.pillarsSubtitle}
              </p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {activities.map((activity) => {
                const Icon = ACTIVITY_ICONS[activity.slug];
                return (
                  <article
                    key={activity.slug}
                    className="glass flex flex-col justify-between rounded-3xl border border-border/60 p-6 shadow-layered transition-transform hover:-translate-y-1"
                  >
                    <div>
                      <div className="mb-4 flex items-center justify-between">
                        <span className="grid size-11 place-items-center rounded-2xl bg-[var(--main)]/12 text-[var(--main)]">
                          <Icon className="size-5" aria-hidden />
                        </span>
                        <span className="font-mono text-xs font-bold text-muted-foreground">
                          {activity.num}
                        </span>
                      </div>
                      <h3 className="font-heading text-xl font-bold">
                        {locale === "ar" ? activity.titleAr : activity.titleEn}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {locale === "ar" ? activity.overviewAr : activity.overviewEn}
                      </p>
                    </div>
                    <Link
                      href={getLocalizedPath(`/activities/${activity.slug}`, urlLocale)}
                      className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--main)] underline-offset-4 hover:underline"
                    >
                      <span>{dict.aboutPage.exploreActivity}</span>
                      <ArrowIcon className="size-4" aria-hidden />
                    </Link>
                  </article>
                );
              })}
            </div>
          </section>
        </main>
        <Footer />
      </PageBackground>
    </>
  );
}
