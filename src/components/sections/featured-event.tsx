"use client";

import { motion } from "framer-motion";
import { CalendarDays, Clock, MapPin, Phone } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { EventPoster } from "@/components/common/event-poster";
import { OrnamentDivider } from "@/components/common/ornament-divider";
import { Button } from "@/components/ui/button";
import { StatusNotice } from "@/components/common/status-notice";
import { useLocale } from "@/i18n/locale-provider";
import { isEnglishPrefixedPath, localizePublicHref } from "@/lib/locale-links";
import { EVENT, IMAGES } from "@/lib/content";
import { isEventEnded } from "@/lib/event-time";
import { fadeUp, slideIn, staggerContainer, viewportOnce } from "@/lib/motion";

type FeaturedEventProps = {
  event?: {
    id: string;
    slug?: string;
    titleAr?: string;
    titleEn?: string;
    descriptionAr?: string;
    descriptionEn?: string;
    date?: Date | string;
    time?: string;
    location?: string;
    posterUrl?: string;
    posterWidth?: number | null;
    posterHeight?: number | null;
    capacityType?: string;
    capacity?: number | null;
    confirmedCount?: number;
    isFull?: boolean;
    userBookingStatus?: string | null;
    poster?: string;
    titleKey?: string;
    dateKey?: string;
    timeKey?: string;
    locationKey?: string;
  };
  isFirst?: boolean;
};

export function FeaturedEvent({ event, isFirst = true }: FeaturedEventProps) {
  const { t, locale, dir } = useLocale();
  const pathname = usePathname();
  const isEnUrl = isEnglishPrefixedPath(pathname);
  const eventId = event?.id || "majlis-ihyaa";
  const bookingStatus = event?.userBookingStatus ?? null;
  const isBooked = Boolean(bookingStatus);
  const isEnded = event?.date ? isEventEnded(event.date, event.time) : false;

  const detailHref = localizePublicHref(
    `/events/${event?.slug || eventId}`,
    isEnUrl,
  );

  const title = event
    ? locale === "ar"
      ? event.titleAr || (event.titleKey ? t(event.titleKey) : "")
      : event.titleEn || (event.titleKey ? t(event.titleKey) : "")
    : t("event.name");

  const dateStr = event?.date
    ? new Date(event.date).toLocaleDateString(
        locale === "ar" ? "ar-MA" : "en-US",
        { year: "numeric", month: "long", day: "numeric" },
      )
    : event?.dateKey
      ? t(event.dateKey)
      : t("event.date");

  const timeStr = event?.time || (event?.timeKey ? t(event.timeKey) : t("event.time"));
  const locationStr =
    event?.location || (event?.locationKey ? t(event.locationKey) : t("event.location"));
  const poster =
    event?.posterUrl && !event.posterUrl.includes("opening-majlis")
      ? event.posterUrl
      : event?.poster || IMAGES.eventPoster;
  const bookHref = event?.slug
    ? `/events/${event.slug}/book`
    : event?.id
      ? `/events/${event.id}/book`
      : EVENT.bookHref;

  const details = [
    { icon: CalendarDays, label: t("event.dateLabel"), value: dateStr },
    { icon: Clock, label: t("event.timeLabel"), value: timeStr },
    {
      icon: MapPin,
      label: t("event.locationLabel"),
      value: locationStr,
    },
  ];

  return (
    <section
      id={isFirst ? "event" : `event-${eventId}`}
      data-testid={`event-card-${eventId}`}
      className="relative overflow-hidden py-24 sm:py-32"
    >
      <div className="bg-spirit-gradient absolute inset-x-0 top-1/2 -z-10 h-[28rem] -translate-y-1/2 opacity-[0.07] blur-3xl" />
      <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 lg:grid-cols-2">
        {/* Poster */}
        <motion.div
          variants={slideIn(dir === "rtl" ? 1 : -1)}
          initial="hidden"
          whileInView="show"
          viewport={viewportOnce}
          data-testid="event-poster-container"
          className="order-1 lg:order-none"
        >
          <EventPoster
            src={poster}
            alt={t("event.posterAlt")}
            badge={t("event.badge")}
            title={title}
            dateStr={dateStr}
            locationStr={locationStr}
            imageWidth={event?.posterWidth}
            imageHeight={event?.posterHeight}
          />
        </motion.div>

        {/* Details */}
        <motion.div
          variants={staggerContainer(0.12)}
          initial="hidden"
          whileInView="show"
          viewport={viewportOnce}
          data-testid="event-details-container"
          className="order-2 lg:order-none flex flex-col items-start gap-5 text-start"
        >
          <motion.span
            variants={fadeUp}
            className="inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-foreground"
          >
            <span className="size-1.5 rounded-full bg-brass" />
            {t("event.kicker")}
          </motion.span>

          <motion.h2
            variants={fadeUp}
            className="font-heading text-3xl font-semibold text-balance sm:text-4xl"
          >
            {t("event.title")}
          </motion.h2>

          <motion.div variants={fadeUp}>
            <OrnamentDivider compact />
          </motion.div>

          <motion.div
            variants={fadeUp}
            className="glass-strong w-full rounded-3xl p-6 shadow-layered transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-1 hover:ring-1 hover:ring-brass/30 sm:p-8"
          >
            {isBooked && (
              <div className="mb-4">
                <StatusNotice
                  variant={bookingStatus === "CONFIRMED" ? "success" : bookingStatus === "PENDING" ? "warning" : "pending"}
                  size="sm"
                  icon={bookingStatus === "CONFIRMED" ? undefined : <Clock className="size-3.5" />}
                  data-testid="booked-state-badge"
                  data-event-id={eventId}
                  id={`booked-badge-${eventId}`}
                  className="shadow-sm"
                >
                  {bookingStatus === "CONFIRMED"
                    ? t("booking.statusConfirmedShort")
                    : bookingStatus === "PENDING"
                      ? t("booking.statusPendingShort")
                      : t("booking.statusWaitlistShort")}
                </StatusNotice>
                {(bookingStatus === "PENDING" || bookingStatus === "WAITLISTED") && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t("booking.statusNotificationNote")}
                  </p>
                )}
              </div>
            )}

            <h3 className="font-heading text-xl font-semibold text-balance sm:text-2xl">
              {event?.id ? (
                <Link href={detailHref} className="hover:text-[var(--main)] hover:underline underline-offset-4">
                  {title}
                </Link>
              ) : (
                title
              )}
            </h3>

            {event?.capacityType === "LIMITED" && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {event.isFull ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/40 bg-purple-500/15 px-3 py-1 text-xs font-bold text-purple-700 dark:text-purple-300">
                    <span>{locale === "ar" ? "المقاعد مكتملة • التسجيل متاح في قائمة الانتظار" : "Event Full • Waitlist Open"}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-700 dark:text-amber-300">
                    <span>
                      {locale === "ar"
                        ? `مقاعد محدودة (${event.confirmedCount || 0}/${event.capacity}) • يتطلب موافقة الإدارة`
                        : `Limited Seats (${event.confirmedCount || 0}/${event.capacity}) • Approval Required`}
                    </span>
                  </span>
                )}
              </div>
            )}

            <ul className="mt-6 flex flex-col gap-4">
              {details.map((d) => (
                <li key={d.label} className="flex items-center gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-gold/25 to-emerald/20 text-brass ring-1 ring-brass/25">
                    <d.icon className="size-5" />
                  </span>
                  <div className="flex flex-col">
                    <span className="text-xs uppercase tracking-wide text-muted-foreground">
                      {d.label}
                    </span>
                    <span className="font-medium">{d.value}</span>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              {isEnded ? (
                <span
                  data-testid={`ended-badge-${eventId}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-stone-500/40 bg-stone-500/15 px-5 py-2.5 text-sm font-semibold text-muted-foreground shadow-sm"
                >
                  {locale === "ar" ? "انتهت الفعالية" : "Event Ended"}
                </span>
              ) : isBooked ? null : (
                <Button
                  asChild
                  data-testid={`book-btn-${eventId}`}
                  className="bg-brass-gradient h-12 min-h-12 shrink-0 whitespace-nowrap rounded-full px-7 text-base font-semibold text-night shadow-layered transition-all hover:-translate-y-0.5 hover:opacity-95"
                >
                  <Link href={bookHref}>
                    {event?.capacityType === "LIMITED"
                      ? event.isFull
                        ? locale === "ar"
                          ? "الانضمام لقائمة الانتظار"
                          : "Join Waitlist"
                        : locale === "ar"
                          ? "طلب حجز مقعد"
                          : "Request Booking"
                      : t("event.cta")}
                  </Link>
                </Button>
              )}
              <a
                href={EVENT.phoneHref}
                className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-brass whitespace-nowrap shrink-0"
              >
                <Phone className="size-4 shrink-0" />
                <span className="whitespace-nowrap">
                  {t("event.inquiryLabel")}:{" "}
                  <span dir="ltr" className="font-semibold">
                    {t("event.phone")}
                  </span>
                </span>
              </a>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
