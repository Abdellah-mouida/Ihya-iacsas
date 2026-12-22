import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Compass, GraduationCap, MapPin, MessageCircle, Users } from "lucide-react";

import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { OrnamentDivider } from "@/components/common/ornament-divider";
import { PageBackground } from "@/components/common/page-background";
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

          <section className="glass-strong relative isolate overflow-hidden rounded-3xl border border-border/60 p-6 shadow-layered sm:p-10">
            <div className="relative z-10 grid items-center gap-8 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="flex flex-col items-start gap-4 text-start">
                <span className="inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-foreground">
                  <span className="size-1.5 rounded-full bg-brass" />
                  {dict.aboutPage.kicker}
                </span>
                <h1 className="font-heading text-3xl font-extrabold text-balance sm:text-4xl lg:text-5xl">
                  {dict.aboutPage.title}
                </h1>
                <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
                  {dict.aboutPage.lead}
                </p>
                <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                  {dict.about.p2}
                </p>
                <div className="mt-2 flex flex-wrap gap-3">
                  <Button asChild className="bg-brass-gradient rounded-full px-6 font-semibold text-night">
                    <Link href={getLocalizedPath("/events", urlLocale)}>
                      {dict.aboutPage.viewEvents}
                    </Link>
                  </Button>
                  <Button asChild variant="outline" className="rounded-full px-6">
                    <Link href={getLocalizedPath("/contact", urlLocale)}>
                      {dict.aboutPage.contactCta}
                    </Link>
                  </Button>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center gap-4">
                <div className="relative size-44 sm:size-56">
                  <Image
                    src={IMAGES.logoCircle}
                    alt={locale === "ar" ? "شعار برنامج إحياء الشبابي" : "Ihyaa Youth Program logo"}
                    fill
                    sizes="224px"
                    className="object-contain"
                    priority
                  />
                </div>
                <p className="text-center text-sm font-medium text-muted-foreground">
                  {dict.hero.title}
                </p>
              </div>
            </div>
          </section>

          <section aria-labelledby="mission-heading" className="mt-12 grid gap-6 lg:grid-cols-2">
            <article className="glass rounded-3xl border border-border/60 p-6 shadow-layered sm:p-8">
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--main)]">
                {dict.aboutPage.missionKicker}
              </span>
              <h2 id="mission-heading" className="mt-2 font-heading text-2xl font-bold sm:text-3xl">
                {dict.aboutPage.missionTitle}
              </h2>
              <OrnamentDivider compact className="my-4 justify-start" />
              <p className="leading-relaxed text-muted-foreground">
                {dict.aboutPage.missionBody}
              </p>
            </article>

            <article className="glass rounded-3xl border border-border/60 p-6 shadow-layered sm:p-8">
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-primary dark:text-brass">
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

          <section aria-labelledby="pillars-heading" className="mt-14">
            <div className="mb-8 text-center">
              <h2 id="pillars-heading" className="font-heading text-3xl font-bold sm:text-4xl">
                {dict.aboutPage.pillarsTitle}
              </h2>
              <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
                {dict.aboutPage.pillarsDesc}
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
                        {locale === "ar" ? activity.leadAr : activity.leadEn}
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
