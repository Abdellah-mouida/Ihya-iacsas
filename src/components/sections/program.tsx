"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { InViewReveal } from "@/components/common/in-view-reveal";
import { OrnamentDivider } from "@/components/common/ornament-divider";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/i18n/locale-provider";
import { isEnglishPrefixedPath, localizePublicHref } from "@/lib/locale-links";

export function Program() {
  const { locale, t } = useLocale();
  const pathname = usePathname();
  const isEnUrl = isEnglishPrefixedPath(pathname);

  return (
    <section
      id="program"
      className="relative isolate flex min-h-[70vh] items-center overflow-visible py-20 text-foreground sm:py-28 z-0"
    >
      {/* A section-sized glow that fades fully before the section edge. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-[5%] inset-y-[10%] z-[1] bg-[radial-gradient(ellipse_55%_55%_at_center,color-mix(in_oklch,var(--gold)_16%,transparent)_0%,transparent_80%)]"
      />

      <InViewReveal
        className="mx-auto flex max-w-3xl flex-col items-center px-5 text-center"
      >
        <span className="inline-flex items-center gap-2 rounded-full border border-brass/25 bg-card/60 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.22em] text-foreground backdrop-blur-md">
          <span className="size-1.5 rounded-full bg-green" />
          {t("program.kicker")}
        </span>

        <h2 className="mt-6 font-display text-4xl font-bold text-balance sm:text-5xl md:text-6xl">
          {t("program.title")}
        </h2>

        <div className="mt-5">
          <OrnamentDivider />
        </div>

        <p
          lang={locale}
          dir={locale === "ar" ? "rtl" : "ltr"}
          className={`text-gradient-brass mt-5 ${
            locale === "ar"
              ? "font-quran text-3xl leading-[1.9] sm:text-4xl sm:leading-[1.9]"
              : "font-display text-3xl font-semibold sm:text-4xl"
          }`}
        >
          {t("program.quote")}
        </p>

        <p className="mt-5 max-w-2xl text-pretty text-lg leading-relaxed text-muted-foreground">
          {t("program.desc")}
        </p>

        <div className="relative z-10 mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button
            asChild
            className="bg-green-gradient h-12 rounded-full px-8 text-base font-semibold text-background shadow-layered ring-1 ring-gold/25 transition-transform duration-200 hover:-translate-y-1 hover:shadow-xl active:translate-y-0"
          >
            <Link href={localizePublicHref("/contact", isEnUrl)}>{t("program.cta")}</Link>
          </Button>
          <Button asChild variant="outline" className="h-12 rounded-full px-6">
            <Link href={localizePublicHref("/about", isEnUrl)}>{t("hero.ctaSecondary")}</Link>
          </Button>
        </div>
      </InViewReveal>
    </section>
  );
}
