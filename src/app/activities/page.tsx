import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Compass, GraduationCap, MessageCircle, Users } from "lucide-react";

import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { PageBackground } from "@/components/common/page-background";
import { PageHeader } from "@/components/common/page-header";
import { SmoothImage } from "@/components/common/smooth-image";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { JsonLd } from "@/components/seo/json-ld";
import { Button } from "@/components/ui/button";
import { getActivityCatalog, type ActivitySlug } from "@/lib/public-catalog";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  getLocalizedPath,
  getRequestLocaleState,
  getSeoCopy,
  getSiteUrl,
} from "@/lib/seo";
import { cn } from "@/lib/utils";
import ar from "../../../locales/ar.json";
import en from "../../../locales/en.json";

const ACTIVITY_ICONS = {
  gatherings: Users,
  outings: Compass,
  dialogues: MessageCircle,
  training: GraduationCap,
} as const;

const ACTIVITY_ACCENTS: Record<
  ActivitySlug,
  { badge: string; borderHover: string; iconBg: string }
> = {
  gatherings: {
    badge: "border-brass/40 bg-brass/12 text-foreground",
    borderHover: "hover:border-brass/45",
    iconBg: "bg-brass/15 text-brass",
  },
  outings: {
    badge: "border-emerald/40 bg-emerald/12 text-foreground",
    borderHover: "hover:border-emerald/45",
    iconBg: "bg-emerald/15 text-emerald",
  },
  dialogues: {
    badge: "border-primary/40 bg-primary/12 text-foreground",
    borderHover: "hover:border-primary/45",
    iconBg: "bg-primary/15 text-primary",
  },
  training: {
    badge: "border-gold/40 bg-gold/15 text-foreground",
    borderHover: "hover:border-gold/50",
    iconBg: "bg-gold/15 text-gold-deep dark:text-gold",
  },
};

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

          <PageHeader
            kicker={dict.activitiesPage.kicker}
            title={dict.activitiesPage.title}
            lead={dict.activitiesPage.lead}
            actions={
              <>
                <Button
                  asChild
                  size="lg"
                  className="bg-brass-gradient h-11 min-h-11 rounded-full px-6 font-semibold text-night shadow-sm hover:opacity-95"
                >
                  <Link href={getLocalizedPath("/events", urlLocale)} className="whitespace-nowrap">
                    {dict.activitiesPage.browseEvents}
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="lg"
                  className="h-11 min-h-11 rounded-full px-6 font-semibold"
                >
                  <Link href={getLocalizedPath("/branches", urlLocale)} className="whitespace-nowrap">
                    {dict.activitiesPage.browseBranches}
                  </Link>
                </Button>
              </>
            }
          />

          <div className="mt-10 space-y-6">
            {activities.map((activity, index) => {
              const Icon = ACTIVITY_ICONS[activity.slug];
              const accent = ACTIVITY_ACCENTS[activity.slug];
              const title = locale === "ar" ? activity.titleAr : activity.titleEn;
              const summary = locale === "ar" ? activity.summaryAr : activity.summaryEn;
              const lead = locale === "ar" ? activity.leadAr : activity.leadEn;
              const highlights = locale === "ar" ? activity.highlightsAr : activity.highlightsEn;
              const alt = locale === "ar" ? activity.imageAltAr : activity.imageAltEn;
              const reverseMedia = index % 2 === 1;

              return (
                <article
                  key={activity.slug}
                  className={cn(
                    "glass group relative isolate grid overflow-hidden rounded-3xl border border-border/60 shadow-layered transition-[border-color,transform] duration-300 hover:-translate-y-0.5 lg:grid-cols-[0.95fr_1.05fr]",
                    accent.borderHover,
                  )}
                >
                  <div
                    className={cn(
                      "relative aspect-[16/10] w-full overflow-hidden bg-muted/30 lg:aspect-auto lg:min-h-[19rem]",
                      reverseMedia ? "lg:order-2" : "lg:order-1",
                    )}
                  >
                    <SmoothImage
                      src={activity.image}
                      alt={alt}
                      fill
                      sizes="(max-width: 1023px) 100vw, 48vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>

                  <div
                    className={cn(
                      "flex flex-col justify-between p-6 sm:p-8",
                      reverseMedia ? "lg:order-1" : "lg:order-2",
                    )}
                  >
                    <div>
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold",
                            accent.badge,
                          )}
                        >
                          <span className={cn("grid size-5 place-items-center rounded-full", accent.iconBg)}>
                            <Icon className="size-3.5" aria-hidden />
                          </span>
                          <span>{dict.activitiesPage.trackLabel} {activity.num}</span>
                        </span>
                        <span className="text-xs font-medium text-muted-foreground">{summary}</span>
                      </div>

                      <h2 className="font-heading text-2xl font-bold sm:text-3xl">{title}</h2>
                      <p className="mt-3 leading-relaxed text-muted-foreground">{lead}</p>
                      <p className="mt-2 text-xs font-medium text-foreground/80">
                        <span className="text-muted-foreground">{dict.activitiesPage.formatLabel}: </span>
                        {locale === "ar" ? activity.formatAr : activity.formatEn}
                      </p>

                      <ul className="mt-4 flex flex-wrap gap-2">
                        {highlights.slice(0, 2).map((item) => (
                          <li
                            key={item}
                            className="rounded-xl border border-border/60 bg-card/55 px-3 py-1.5 text-xs font-medium text-foreground/90"
                          >
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-4">
                      <Link
                        href={getLocalizedPath(`/activities/${activity.slug}`, urlLocale)}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--main)] underline-offset-4 hover:underline"
                      >
                        <span>{dict.aboutPage.exploreActivity}</span>
                        <ArrowIcon className="size-4" aria-hidden />
                      </Link>
                      <Link
                        href={getLocalizedPath("/gallery", urlLocale)}
                        className="text-xs font-medium text-muted-foreground hover:text-foreground"
                      >
                        {dict.activitiesPage.browseGallery}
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
