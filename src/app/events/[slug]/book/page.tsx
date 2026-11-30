import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { auth } from "@/auth";
import { BookingFallback } from "@/components/common/booking-fallback";
import { BookingStepper } from "@/components/common/booking-stepper";
import { LanguageSwitcher } from "@/components/common/language-switcher";
import { ThemeToggle } from "@/components/common/theme-toggle";
import { IMAGES } from "@/lib/content";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "حجز — مجالس إحياء | برنامج إحياء الشبابي",
  description: "Booking flow for Ihyaa events.",
  robots: { index: false, follow: false },
};

export default async function EventBookPage({
  params,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ eventId?: string }>;
}) {
  const { slug } = await params;
  const currentPath = `/events/${encodeURIComponent(slug)}/book`;

  const session = await auth();
  if (!session?.user?.id) {
    redirect(`/login?callbackUrl=${encodeURIComponent(currentPath)}`);
  }
  if (!session.user.onboardingComplete) {
    redirect(`/onboarding?callbackUrl=${encodeURIComponent(currentPath)}`);
  }

  // The route slug is the single source of truth for the event
  let targetEventId = slug;

  // Resolve event from database strictly by slug or ID
  const event = await prisma.event.findFirst({
    where: {
      OR: [
        { slug: slug },
        { id: slug },
        { slug: { startsWith: slug } },
        { id: { startsWith: slug } },
        { slug: { contains: slug } },
        { id: { contains: slug } },
      ],
    },
    select: { id: true, slug: true, bookingOpen: true },
  });

  if (event) {
    targetEventId = event.slug || event.id;
  }

  // Redirect only when this signed-in account has a matching booking row.
  const headerList = await headers();
  const isServerAction = headerList.has("next-action");

  if (!isServerAction && event) {
    const existing = await prisma.booking.findFirst({
      where: {
        eventId: event.id,
        userId: session.user.id,
      },
    });
    if (existing) {
      redirect(`/events#event-${targetEventId}`);
    }
  }

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 pt-6">
        <Link href="/" className="group flex items-center gap-2.5" aria-label="Ihyaa">
          <span className="relative shrink-0">
            <Image
              src={IMAGES.logoCircle}
              alt="Ihyaa"
              width={40}
              height={40}
              priority
              className="size-10 object-contain transition-transform duration-300 group-hover:scale-105"
            />
          </span>
          <span className="font-heading text-xl font-bold text-foreground">
            إحياء
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8 sm:py-12">
        <Suspense fallback={<BookingFallback />}>
          <BookingStepper initialEventId={targetEventId} />
        </Suspense>
      </main>
    </div>
  );
}
