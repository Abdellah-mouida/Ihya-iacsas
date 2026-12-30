"use client";

import { SmoothImage } from "@/components/common/smooth-image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CalendarDays, Info } from "lucide-react";

import styles from "./hero.module.css";
import { Button } from "@/components/ui/button";
import { InViewMount } from "@/components/common/in-view-mount";
import { useLocale } from "@/i18n/locale-provider";
import { EVENTS_HREF, IMAGES } from "@/lib/content";
import { isEnglishPrefixedPath, localizePublicHref } from "@/lib/locale-links";
import { useLowPower } from "@/hooks/use-low-power";
import FoldText from "@/components/FoldText";

const HERO_SPLASH_PATH = "M .08 .24 C .11 .14 .23 .10 .33 .15 C .41 .06 .53 .04 .61 .12 C .72 .08 .83 .13 .86 .24 C .96 .25 .99 .35 .95 .44 C 1 .54 .97 .64 .91 .70 C .96 .81 .87 .91 .77 .89 C .69 .98 .58 .97 .50 .92 C .40 .99 .29 .93 .25 .84 C .14 .89 .05 .82 .09 .72 C .01 .64 .03 .52 .08 .44 C .02 .36 .03 .29 .08 .24 Z";
function groupPortraitLoader({ width }: { width: number }) {
  // shortcut: serve the nearest pre-encoded AVIF; cap at 2048px to avoid a missing srcset candidate.
  const availableWidths = [384, 640, 750, 828, 1080, 1200, 1800, 1920, 2048];
  const selectedWidth =
    availableWidths.find((candidate) => candidate >= width) ?? 2048;
  return `/images/group-portrait-hero-${selectedWidth}.avif`;
}

export function Hero() {
  const { t, locale } = useLocale();
  const pathname = usePathname();
  const isEnUrl = isEnglishPrefixedPath(pathname);
  const lowPower = useLowPower();
  const sectionRef = useRef<HTMLElement>(null);
  const foldStateRef = useRef<string | null>(null);
  const [foldPaused, setFoldPaused] = useState(false);
  const [heroImageLoaded, setHeroImageLoaded] = useState(false);
  const headline = t("hero.h1");
  const supportingVerse = t("hero.title");

  const handleHeroImageLoad = useCallback(() => {
    setHeroImageLoaded(true);
  }, []);

  useLayoutEffect(() => {
    const img = sectionRef.current?.querySelector<HTMLImageElement>(
      "[data-testid='hero-photo-frame'] img",
    );
    if (img?.complete && img.naturalWidth > 0) {
      setHeroImageLoaded(true);
    }
  }, []);

  const handleFoldStateChange = useCallback((state: string) => {
    foldStateRef.current = state;
    const section = sectionRef.current;
    if (!section) return;
    section.dataset.foldState = state;
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    if (foldStateRef.current) {
      section.dataset.foldState = foldStateRef.current;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = entry.isIntersecting;
        section.dataset.foldVisible = String(visible);
        section.dataset.foldPaused = String(!visible);
        setFoldPaused(!visible);
      },
      { threshold: 0.1 },
    );
    observer.observe(section);
    return () => {
      observer.disconnect();
      delete section.dataset.foldVisible;
      delete section.dataset.foldState;
      delete section.dataset.foldPaused;
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      id="home"
      className={`${styles.heroSection} relative z-10 mb-[-3.5rem] overflow-visible px-4 pb-0 text-foreground sm:px-6`}
    >
      <div className={`${styles.heroInner} mx-auto grid max-w-6xl items-center gap-6 sm:gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12`}>
        <div
          data-testid="hero-frame"
          className={`${styles.frameWrap} order-1 mx-auto w-full max-w-[760px] lg:order-2`}
        >
          <svg
            aria-hidden="true"
            className={styles.clipDefinitions}
            viewBox="0 0 1 1"
            preserveAspectRatio="none"
          >
            <defs>
              <clipPath
                id="ihyaa-hero-splash"
                clipPathUnits="objectBoundingBox"
              >
                <path d={HERO_SPLASH_PATH} />
              </clipPath>
            </defs>
          </svg>
          <svg
            aria-hidden="true"
            data-testid="hero-frame-shadow"
            data-shadow-loaded={heroImageLoaded ? "true" : "false"}
            className={`${styles.frameShadow} ${heroImageLoaded ? styles.frameShadowVisible : ""}`}
            viewBox="0 0 1 1"
            preserveAspectRatio="none"
          >
            <path d={HERO_SPLASH_PATH} />
          </svg>
          <InViewMount className={styles.ornamentHost}>
            <svg
              aria-hidden="true"
              className={
                lowPower
                  ? styles.splashOrnaments
                  : `${styles.splashOrnaments} ${styles.drift}`
              }
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <path d="M 8 24 C 11 14 23 10 33 15 C 41 6 53 4 61 12 C 72 8 83 13 86 24 C 96 25 99 35 95 44 C 100 54 97 64 91 70 C 96 81 87 91 77 89 C 69 98 58 97 50 92 C 40 99 29 93 25 84 C 14 89 5 82 9 72 C 1 64 3 52 8 44 C 2 36 3 29 8 24 Z" />
              <circle cx="28" cy="8" r="1.7" />
              <circle cx="72" cy="5" r="1.1" />
              <circle cx="92" cy="19" r="1.3" />
            </svg>
          </InViewMount>
          <div
            data-testid="hero-photo-frame"
            className={`${styles.photoFrame} relative mx-auto aspect-[1.351/1] w-full max-w-[760px]`}
          >
            <SmoothImage
              src={IMAGES.groupPortraitHero}
              loader={groupPortraitLoader}
              alt={t("hero.photoAlt")}
              fill
              priority
              revealImmediately
              fadeDurationMs={250}
              fetchPriority="high"
              onLoad={handleHeroImageLoad}
              sizes="(max-width: 639px) calc(100vw - 2rem), (max-width: 1023px) calc(100vw - 3rem), (max-width: 1199px) calc(55vw - 3.3rem), 607px"
              className="object-cover object-center"
            />
          </div>
        </div>

        <div
          data-testid="hero-copy"
          className="relative z-10 order-2 flex flex-col items-start text-start lg:order-1"
        >
          <h1 className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-full border border-border/60 bg-card/65 px-3 py-1.5 text-xs font-semibold leading-normal tracking-wide text-foreground/90 backdrop-blur-sm sm:min-h-10 sm:px-3.5 sm:py-2 sm:text-sm">
            <span className="size-1.5 shrink-0 rounded-full bg-brass" aria-hidden="true" />
            <span className="min-w-0 whitespace-normal text-pretty sm:whitespace-nowrap">{headline}</span>
          </h1>

          <div className="relative mt-2.5 w-full sm:mt-3.5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 -inset-y-1 -z-10 rounded-3xl bg-[radial-gradient(ellipse_62%_58%_at_35%_50%,color-mix(in_oklch,var(--main)_10%,transparent)_0%,transparent_72%)]"
            />
            <FoldText
              key={locale}
              as="p"
              data-rb="FoldText"
              data-testid="hero-verse"
              text={supportingVerse}
              foldStyle="paper"
              splitBy={locale === "ar" ? "word" : "char"}
              hinge="top"
              trigger="mount"
              foldAngle={92}
              duration={0.65}
              stagger={0.045}
              staggerFrom="start"
              ease="power3.out"
              loopDelay={1.4}
              hoverRefold={!lowPower}
              refoldRadius={140}
              refoldAngle={45}
              perspective={700}
              creaseShading={0.55}
              fontSize="inherit"
              fontWeight={locale === "ar" ? 700 : 800}
              gradient={["var(--hero-title-start)", "var(--hero-title-end)"]}
              paused={foldPaused}
              onStateChange={handleFoldStateChange}
              wordTestId="hero-heading-word"
              pieceTestId="hero-fold-piece"
              lang={locale}
              dir={locale === "ar" ? "rtl" : "ltr"}
              className={`${styles.heroTitle} block w-full max-w-[34rem] min-h-[4.75rem] sm:min-h-[5.5rem] lg:min-h-[7.75rem] lg:max-w-none ${
                locale === "ar"
                  ? "font-quran font-bold text-[clamp(2rem,8.4vw,2.95rem)] leading-[1.82] lg:text-[clamp(2.55rem,3.6vw,3.45rem)] lg:leading-[1.82]"
                  : "font-display font-extrabold text-[clamp(1.38rem,5.4vw,2.55rem)] leading-[1.24] lg:text-[clamp(2.3rem,3.15vw,3.15rem)] lg:leading-[1.22]"
              }`}
            />
          </div>

          <p className="mt-2 sm:mt-2.5 min-h-[8.25rem] sm:min-h-[5.5rem] lg:min-h-[6rem] w-full max-w-[34rem] text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            {t("hero.supportingDesc")}
          </p>
          <div className="mt-4 sm:mt-7 flex w-full flex-col items-stretch gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            <Button
              asChild
              size="lg"
              className="h-12 min-h-12 w-full shrink-0 rounded-full bg-[var(--main)] px-6 font-semibold text-background transition-[transform,opacity] hover:-translate-y-0.5 hover:opacity-90 sm:w-auto"
            >
              <Link href={localizePublicHref(EVENTS_HREF, isEnUrl)} dir="ltr" className="inline-flex items-center justify-center gap-2 whitespace-nowrap">
                <CalendarDays aria-hidden className="size-5 shrink-0" />
                <span dir="auto" className="inline-block min-w-[8.5rem] text-center">
                  {t("hero.ctaPrimary")}
                </span>
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="h-12 min-h-12 w-full shrink-0 rounded-full border-border/70 bg-background/50 px-6 font-semibold text-foreground backdrop-blur-sm transition-[transform,background-color] hover:-translate-y-0.5 hover:bg-muted/70 sm:w-auto"
            >
              <Link href={localizePublicHref("/about", isEnUrl)} dir="ltr" className="inline-flex items-center justify-center gap-2 whitespace-nowrap">
                <Info aria-hidden className="size-5 shrink-0" />
                <span dir="auto" className="inline-block min-w-[8.5rem] text-center">
                  {t("hero.ctaSecondary")}
                </span>
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
