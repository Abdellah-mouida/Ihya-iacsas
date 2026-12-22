import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Compass, GraduationCap, MessageCircle, Users } from "lucide-react";

import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { PageBackground } from "@/components/common/page-background";
import { SmoothImage } from "@/components/common/smooth-image";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { JsonLd } from "@/components/seo/json-ld";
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
    path: "/activities",
    title: copy.activitiesTitle,
    description: copy.activitiesDesc,
  });
}

export default async function ActivitiesPage() {
  const [session, { locale, urlLocale }] = await Promise.all([
    auth(),
    getRequestLocaleState(),
  ]);
  const dict = locale === "en" ? en : ar;
  const copy = getSeoCopy(locale);
  const siteUrl = getSiteUrl();
  const localizedPath = getLocalizedPath("/activities", urlLocale);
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
              { name: dict.breadcrumbs.activities, path: "/activities" },
            ],
            urlLocale,
          ),
          buildWebPageJsonLd({
            siteUrl,
            path: localizedPath,
            locale,
            title: copy.activitiesTitle,
            description: copy.activitiesDesc,
            type: "CollectionPage",
          }),
        ]}
      />
      <GlassNavbar initialSession={session} />
      <PageBackground variant="content">
        <main className="relative z-10 mx-auto max-w-6xl px-4 pt-28 pb-20 sm:px-6 sm:pt-36">
          <Breadcrumbs items={[{ label: dict.breadcrumbs.activities }]} />

          <header className="mb-12 max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-foreground">
              <span className="size-1.5 rounded-full bg-brass" />
              {dict.activitiesPage.kicker}
            </span>
            <h1 className="mt-4 font-heading text-3xl font-extrabold text-balance sm:text-4xl lg:text-5xl">
              {dict.activitiesPage.title}
            </h1>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
              {dict.activitiesPage.lead}
            </p>
          </header>

          <div className="grid gap-8 md:grid-cols-2">
            {activities.map((activity) => {
              const Icon = ACTIVITY_ICONS[activity.slug];
              const title = locale === "ar" ? activity.titleAr : activity.titleEn;
              const lead = locale === "ar" ? activity.leadAr : activity.leadEn;
              const alt = locale === "ar" ? activity.imageAltAr : activity.imageAltEn;

              return (
                <article
                  key={activity.slug}
                  className="glass group flex flex-col overflow-hidden rounded-3xl border border-border/60 shadow-layered transition-transform hover:-translate-y-1"
                >
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-muted/30">
                    <SmoothImage
                      src={activity.image}
                      alt={alt}
                      fill
                      sizes="(max-width: 768px) 100vw, 50vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex flex-1 flex-col p-6 sm:p-7">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--main)]">
                        <Icon className="size-4" aria-hidden />
                        <span>{activity.num}</span>
                      </span>
                    </div>
                    <h2 className="font-heading text-2xl font-bold">{title}</h2>
                    <p className="mt-3 flex-1 leading-relaxed text-muted-foreground">{lead}</p>
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-4">
                      <Link
                        href={getLocalizedPath(`/activities/${activity.slug}`, urlLocale)}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--main)] underline-offset-4 hover:underline"
                      >
                        <span>{dict.aboutPage.exploreActivity}</span>
                        <ArrowIcon className="size-4" aria-hidden />
                      </Link>
                      <Link
                        href={getLocalizedPath("/events", urlLocale)}
                        className="text-xs font-medium text-muted-foreground hover:text-foreground"
                      >
                        {dict.activitiesPage.browseEvents}
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </main>
        <Footer />
      </PageBackground>
    </>
  );
}
