import type { Metadata } from "next";

import { auth } from "@/auth";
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
  getRequestLocale,
  getSeoCopy,
  getSiteUrl,
} from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    path: "/events",
    title: copy.eventsTitle,
    description: copy.eventsDesc,
    ogImage: "/events/opengraph-image",
  });
}

export default async function EventsPage() {
  const [session, locale, events] = await Promise.all([
    auth(),
    getRequestLocale(),
    getCachedPublicEventsSummary().catch(() => []),
  ]);
  const siteUrl = getSiteUrl();

  const eventSchemas = events.map((ev) => ({
    "@context": "https://schema.org",
    "@type": "Event",
    name: locale === "ar" ? ev.titleAr : ev.titleEn || ev.titleAr,
    description:
      (locale === "ar" ? ev.descriptionAr : ev.descriptionEn || ev.descriptionAr) || undefined,
    startDate: ev.date,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: ev.ended
      ? "https://schema.org/EventScheduled"
      : "https://schema.org/EventScheduled",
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
    url: `${siteUrl}/events#event-${ev.slug || ev.id}`,
    organizer: {
      "@type": "Organization",
      name: locale === "ar" ? BRAND_NAME_AR : BRAND_NAME_EN,
      url: siteUrl,
    },
  }));

  return (
    <PageBackground variant="content">
      <JsonLd
        data={[
          buildBreadcrumbJsonLd(siteUrl, [
            { name: locale === "ar" ? "الرئيسية" : "Home", path: "/" },
            { name: locale === "ar" ? "الفعاليات" : "Events", path: "/events" },
          ]),
          ...eventSchemas,
        ]}
      />
      <GlassNavbar initialSession={session} />
      <main className="relative">
        <EventsClientView />
      </main>
      <Footer />
    </PageBackground>
  );
}
