import type { Metadata } from "next";

import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { PageBackground } from "@/components/common/page-background";
import { JsonLd } from "@/components/seo/json-ld";
import { EventsClientView } from "@/components/sections/events-client-view";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { getCachedPublicEventsSummary } from "@/lib/public-home-data";
import {
  BRAND_NAME_AR,
  BRAND_NAME_EN,
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  getLocalizedPath,
  getRequestLocaleState,
  getSeoCopy,
  getSiteUrl,
} from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, urlLocale } = await getRequestLocaleState();
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    urlLocale,
    path: "/events",
    title: copy.eventsTitle,
    description: copy.eventsDesc,
    ogImage: "/events/opengraph-image",
  });
}

export default async function EventsPage() {
  const [session, localeState, events] = await Promise.all([
    auth(),
    getRequestLocaleState(),
    getCachedPublicEventsSummary().catch(() => []),
  ]);
  const { locale, urlLocale } = localeState;
  const siteUrl = getSiteUrl();
  const copy = getSeoCopy(locale);
  const localizedEventsPath = getLocalizedPath("/events", urlLocale);

  const eventSchemas = events.map((ev) => {
    const eventUrl = `${siteUrl}${getLocalizedPath(`/events/${ev.slug || ev.id}`, urlLocale)}`;
    return {
      "@context": "https://schema.org",
      "@type": "Event",
      "@id": eventUrl,
      name: locale === "ar" ? ev.titleAr : ev.titleEn || ev.titleAr,
      description:
        (locale === "ar"
          ? ev.descriptionAr
          : ev.descriptionEn || ev.descriptionAr) || undefined,
      startDate: ev.date,
      inLanguage: locale === "ar" ? "ar-MA" : "en-US",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      eventStatus: "https://schema.org/EventScheduled",
      location: {
        "@type": "Place",
        name: ev.location,
        address: {
          "@type": "PostalAddress",
          addressLocality: ev.location,
          addressCountry: "MA",
        },
      },
      image: ev.posterUrl
        ? [ev.posterUrl.startsWith("http") ? ev.posterUrl : `${siteUrl}${ev.posterUrl}`]
        : [`${siteUrl}/events/opengraph-image`],
      url: eventUrl,
      organizer: {
        "@type": "Organization",
        "@id": `${siteUrl}/#organization`,
        name: locale === "ar" ? BRAND_NAME_AR : BRAND_NAME_EN,
        url: siteUrl,
      },
    };
  });

  return (
    <PageBackground variant="content">
      <JsonLd
        data={[
          buildWebPageJsonLd({
            siteUrl,
            path: localizedEventsPath,
            locale,
            title: copy.eventsTitle,
            description: copy.eventsDesc,
            type: "CollectionPage",
          }),
          buildBreadcrumbJsonLd(
            siteUrl,
            [
              { name: locale === "ar" ? "الرئيسية" : "Home", path: "/" },
              { name: locale === "ar" ? "الفعاليات" : "Events", path: "/events" },
            ],
            urlLocale,
          ),
          ...eventSchemas,
        ]}
      />
      <GlassNavbar initialSession={session} />
      <main className="relative">
        <div className="mx-auto max-w-6xl px-4 pt-24 sm:px-6 sm:pt-28">
          <Breadcrumbs
            items={[{ label: locale === "ar" ? "الفعاليات" : "Events" }]}
            className="mb-0"
          />
        </div>
        <EventsClientView initialEvents={events} />
      </main>
      <Footer />
    </PageBackground>
  );
}
