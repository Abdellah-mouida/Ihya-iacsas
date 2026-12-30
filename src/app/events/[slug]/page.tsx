import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock,
  MapPin,
  Phone,
  Users,
} from "lucide-react";

import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { EventPoster } from "@/components/common/event-poster";
import { PageBackground } from "@/components/common/page-background";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { JsonLd } from "@/components/seo/json-ld";
import { Button } from "@/components/ui/button";
import { EVENT, IMAGES } from "@/lib/content";
import { getActivityCatalog } from "@/lib/public-catalog";
import {
  buildBreadcrumbJsonLd,
  buildEventJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  getLocalizedPath,
  getRequestLocaleState,
  getSiteUrl,
} from "@/lib/seo";
import { getEventByIdOrSlugForViewer } from "@/lib/services/events";
import ar from "../../../../locales/ar.json";
import en from "../../../../locales/en.json";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const [{ slug }, { locale, urlLocale }] = await Promise.all([
    params,
    getRequestLocaleState(),
  ]);
  const event = await getEventByIdOrSlugForViewer(slug, null).catch(() => null);
  if (!event) {
    return buildPageMetadata({
      locale,
      urlLocale,
      path: `/events/${slug}`,
      title: locale === "ar" ? "الفعالية غير موجودة" : "Event Not Found",
      description:
        locale === "ar"
          ? "الفعالية المطلوبة غير متاحة."
          : "The requested event could not be found.",
      robots: { index: false, follow: false },
    });
  }

  const title = locale === "ar" ? event.titleAr : event.titleEn || event.titleAr;
  const rawDesc =
    (locale === "ar" ? event.descriptionAr : event.descriptionEn || event.descriptionAr)?.trim() ||
    (locale === "ar"
      ? `${title} — فعالية من تنظيم برنامج إحياء الشبابي في ${event.location}.`
      : `${title} — organized by Ihyaa Youth Program in ${event.location}.`);

  return buildPageMetadata({
    locale,
    urlLocale,
    path: `/events/${event.slug || event.id}`,
    title,
    description: rawDesc.slice(0, 160),
    ogImage: event.posterUrl || "/events/opengraph-image",
  });
}

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [{ slug }, session, { locale, urlLocale }] = await Promise.all([
    params,
    auth(),
    getRequestLocaleState(),
  ]);

  const event = await getEventByIdOrSlugForViewer(
    slug,
    session?.user?.id ?? null,
  ).catch(() => null);

  if (!event) {
    notFound();
  }

  const dict = locale === "en" ? en : ar;
  const siteUrl = getSiteUrl();
  const canonicalSlug = event.slug || event.id;
  const basePath = `/events/${canonicalSlug}`;
  const localizedPath = getLocalizedPath(basePath, urlLocale);
  const title = locale === "ar" ? event.titleAr : event.titleEn || event.titleAr;
  const description =
    (locale === "ar"
      ? event.descriptionAr
      : event.descriptionEn || event.descriptionAr) ||
    dict.eventDetail.aboutProgramNote;
  const dateFormatted = new Date(event.date).toLocaleDateString(
    locale === "ar" ? "ar-MA" : "en-US",
    { year: "numeric", month: "long", day: "numeric" },
  );
  const poster =
    event.posterUrl && !event.posterUrl.includes("opening-majlis")
      ? event.posterUrl
      : IMAGES.eventPoster;
  const BackIcon = locale === "ar" ? ArrowRight : ArrowLeft;
  const activities = getActivityCatalog().slice(0, 2);

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd(
            siteUrl,
            [
              { name: dict.breadcrumbs.home, path: "/" },
              { name: dict.breadcrumbs.events, path: "/events" },
              { name: title, path: basePath },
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
          buildEventJsonLd({
            siteUrl,
            locale,
            urlLocale,
            event: {
              id: event.id,
              slug: canonicalSlug,
              titleAr: event.titleAr,
              titleEn: event.titleEn,
              descriptionAr: event.descriptionAr,
              descriptionEn: event.descriptionEn,
              date: event.date,
              location: event.location,
              posterUrl: poster,
              ended: event.isEnded,
            },
          }),
        ]}
      />
      <GlassNavbar initialSession={session} />
      <PageBackground variant="content">
        <main className="relative z-10 mx-auto max-w-6xl px-4 pt-28 pb-20 sm:px-6 sm:pt-36">
          <Breadcrumbs
            items={[
              { label: dict.breadcrumbs.events, href: "/events" },
              { label: title },
            ]}
          />

          <div className="mb-6">
            <Link
              href={getLocalizedPath("/events", urlLocale)}
              className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <BackIcon className="size-4" aria-hidden />
              <span>{dict.eventDetail.backToEvents}</span>
            </Link>
          </div>

          <article className="glass-strong grid gap-8 rounded-3xl border border-border/60 p-6 shadow-layered lg:grid-cols-[0.9fr_1.1fr] lg:p-10">
            <div>
              <EventPoster
                src={poster}
                alt={title}
                imageWidth={event.posterWidth}
                imageHeight={event.posterHeight}
              />
            </div>

            <div className="flex flex-col items-start justify-center gap-5 text-start">
              <span className="inline-flex items-center gap-2 rounded-full border border-brass/30 bg-brass/10 px-3.5 py-1 text-xs font-semibold text-primary dark:text-brass">
                {event.isEnded
                  ? dict.eventDetail.statusEnded
                  : event.isRegistrationOpen
                    ? dict.eventDetail.statusOpen
                    : dict.eventDetail.statusClosed}
              </span>

              <h1 className="font-display text-3xl font-bold leading-snug text-balance sm:text-4xl sm:leading-tight">
                {title}
              </h1>

              <p className="leading-relaxed text-muted-foreground">{description}</p>

              <dl className="grid w-full gap-4 rounded-2xl border border-border/60 bg-card/50 p-5 sm:grid-cols-2">
                <div className="flex items-start gap-3">
                  <CalendarDays className="mt-0.5 size-5 shrink-0 text-brass" aria-hidden />
                  <div>
                    <dt className="text-xs text-muted-foreground">{dict.event.dateLabel}</dt>
                    <dd className="font-semibold">{dateFormatted}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock className="mt-0.5 size-5 shrink-0 text-brass" aria-hidden />
                  <div>
                    <dt className="text-xs text-muted-foreground">{dict.event.timeLabel}</dt>
                    <dd className="font-semibold">{event.time}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 size-5 shrink-0 text-brass" aria-hidden />
                  <div>
                    <dt className="text-xs text-muted-foreground">{dict.event.locationLabel}</dt>
                    <dd className="font-semibold">{event.location}</dd>
                  </div>
                </div>
                {event.capacityType === "LIMITED" && event.capacity ? (
                  <div className="flex items-start gap-3">
                    <Users className="mt-0.5 size-5 shrink-0 text-brass" aria-hidden />
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        {locale === "ar" ? "السعة" : "Capacity"}
                      </dt>
                      <dd className="font-semibold">
                        {event.confirmedCount}/{event.capacity}
                      </dd>
                    </div>
                  </div>
                ) : null}
              </dl>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {!event.isEnded && event.bookingOpen ? (
                  <Button asChild size="lg" className="bg-brass-gradient h-11 min-h-11 shrink-0 whitespace-nowrap rounded-full px-7 font-semibold text-night">
                    <Link href={`/events/${canonicalSlug}/book`}>
                      {dict.eventDetail.bookCta}
                    </Link>
                  </Button>
                ) : null}
                <Button asChild variant="outline" size="lg" className="h-11 min-h-11 shrink-0 whitespace-nowrap rounded-full px-6 font-semibold">
                  <Link href={getLocalizedPath("/events", urlLocale)}>
                    {dict.eventDetail.viewAllEvents}
                  </Link>
                </Button>
                <a
                  href={EVENT.phoneHref}
                  className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-brass"
                >
                  <Phone className="size-4" aria-hidden />
                  <span dir="ltr">{EVENT.phone}</span>
                </a>
              </div>

              <div className="mt-2 flex flex-wrap gap-3 border-t border-border/50 pt-4 text-xs font-semibold text-muted-foreground">
                <Link
                  href={getLocalizedPath("/branches", urlLocale)}
                  className="hover:text-[var(--main)] hover:underline"
                >
                  {dict.eventDetail.findBranch}
                </Link>
                <span>•</span>
                {activities.map((act) => (
                  <Link
                    key={act.slug}
                    href={getLocalizedPath(`/activities/${act.slug}`, urlLocale)}
                    className="hover:text-[var(--main)] hover:underline"
                  >
                    {locale === "ar" ? act.titleAr : act.titleEn}
                  </Link>
                ))}
              </div>
            </div>
          </article>
        </main>
        <Footer />
      </PageBackground>
    </>
  );
}
