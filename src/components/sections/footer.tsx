"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Globe, MapPin, Phone, Search } from "lucide-react";

import { LanguageSwitcher } from "@/components/common/language-switcher";
import { OrnamentDivider } from "@/components/common/ornament-divider";
import { SocialIcon } from "@/components/common/social-icons";
import { useLocale } from "@/i18n/locale-provider";
import { SOCIAL_LINKS } from "@/config/social";
import { EVENT, IMAGES } from "@/lib/content";
import { isEnglishPrefixedPath, localizePublicHref } from "@/lib/locale-links";

const MAIN_NAV_LINKS = [
  { key: "nav.home", href: "/" },
  { key: "nav.about", href: "/about" },
  { key: "nav.contact", href: "/contact" },
  { key: "nav.search", href: "/search" },
] as const;

const ACTIVITIES_EVENTS_LINKS = [
  { key: "nav.events", href: "/events" },
  { key: "nav.activities", href: "/activities" },
  { key: "nav.gallery", href: "/gallery" },
  { key: "nav.branches", href: "/branches" },
] as const;

const IMPORTANT_PAGES_LINKS = [
  { key: "nav.about", href: "/about" },
  { key: "nav.branches", href: "/branches" },
  { key: "nav.book", href: EVENT.bookHref },
] as const;

export function Footer() {
  const { t } = useLocale();
  const pathname = usePathname();
  const isEnUrl = isEnglishPrefixedPath(pathname);
  const year = new Date().getFullYear();

  return (
    <footer className="relative isolate overflow-hidden border-t border-border/50 bg-background/40 pt-16 pb-8 backdrop-blur-sm z-0">
      <div className="relative z-10 mx-auto max-w-6xl px-5">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* 1. Ihyaa brand & identity */}
          <div className="flex flex-col gap-4">
            <Link
              href={localizePublicHref("/", isEnUrl)}
              className="flex w-max items-center gap-3"
              aria-label={t("nav.brand")}
            >
              <Image
                src={IMAGES.logoCircle}
                alt=""
                width={44}
                height={44}
                className="size-11 object-contain"
              />
              <span className="text-gradient-brass font-heading text-2xl font-bold">
                {t("nav.brand")}
              </span>
            </Link>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t("footer.desc")}
            </p>

            {/* 7. Verified social profiles */}
            <div className="pt-1">
              <span className="mb-2.5 block text-xs font-medium text-muted-foreground">
                {t("contact.socialTitle")}
              </span>
              <div className="flex items-center gap-2">
                {SOCIAL_LINKS.map((social) => (
                  <a
                    key={social.platform}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t(social.ariaLabelKey)}
                    className="glass inline-flex size-11 min-h-11 min-w-11 items-center justify-center rounded-xl text-foreground transition-colors hover:text-brass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <SocialIcon platform={social.platform} className="size-5" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* 2. Main navigation */}
          <div className="flex flex-col gap-3">
            <h2 className="font-heading text-sm font-semibold uppercase tracking-wide text-primary dark:text-brass">
              {t("footer.quickLinks")}
            </h2>
            <ul className="flex flex-col gap-2">
              {MAIN_NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={localizePublicHref(link.href, isEnUrl)}
                    className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-[var(--main)]"
                  >
                    {link.href === "/search" ? (
                      <Search className="size-3.5" aria-hidden />
                    ) : null}
                    <span>{t(link.key)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* 3. Activities & events */}
          <div className="flex flex-col gap-3">
            <h2 className="font-heading text-sm font-semibold uppercase tracking-wide text-primary dark:text-brass">
              {t("footer.activitiesLinks")}
            </h2>
            <ul className="flex flex-col gap-2">
              {ACTIVITIES_EVENTS_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={localizePublicHref(link.href, isEnUrl)}
                    className="text-sm text-muted-foreground transition-colors hover:text-[var(--main)]"
                  >
                    {t(link.key)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* 4. Important pages + Contact + 6. Language switcher */}
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-3">
              <h2 className="font-heading text-sm font-semibold uppercase tracking-wide text-primary dark:text-brass">
                {t("footer.importantPages")}
              </h2>
              <ul className="flex flex-col gap-2">
                {IMPORTANT_PAGES_LINKS.map((link) => (
                  <li key={`${link.key}-${link.href}`}>
                    <Link
                      href={
                        link.href === EVENT.bookHref
                          ? link.href
                          : localizePublicHref(link.href, isEnUrl)
                      }
                      className={
                        link.href === EVENT.bookHref
                          ? "text-sm font-semibold text-primary hover:underline dark:text-brass"
                          : "text-sm text-muted-foreground transition-colors hover:text-[var(--main)]"
                      }
                    >
                      {t(link.key)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col gap-2 text-sm text-muted-foreground">
              <h3 className="font-heading text-xs font-semibold uppercase tracking-wide text-foreground/80">
                {t("footer.contactTitle")}
              </h3>
              <a
                href={EVENT.phoneHref}
                dir="ltr"
                className="inline-flex w-max items-center gap-1.5 transition-colors hover:text-[var(--main)]"
              >
                <Phone className="size-3.5" aria-hidden />
                <span>{t("contact.phone")}</span>
              </a>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5" aria-hidden />
                <span>{t("contact.location")}</span>
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Globe className="size-3.5" aria-hidden />
                <span>{t("footer.languageTitle")}</span>
              </span>
              <LanguageSwitcher className="w-max" />
            </div>
          </div>
        </div>

        <OrnamentDivider className="my-8" />

        {/* Bottom utility bar: 8. Copyright + 5. Privacy & Terms + 9. Developer credit (MDX) */}
        <div className="flex flex-col items-center justify-between gap-3 text-center text-xs text-muted-foreground sm:flex-row sm:text-start">
          <p data-testid="footer-copyright">
            © {year} {t("nav.brand")}. {t("footer.rights")}
          </p>

          <nav
            aria-label={t("footer.legalTitle")}
            className="flex flex-wrap items-center justify-center gap-4 text-xs font-medium"
          >
            <Link
              href={localizePublicHref("/terms", isEnUrl)}
              className="transition-colors hover:text-brass"
            >
              {t("terms.title")}
            </Link>
            <span className="text-border" aria-hidden>
              •
            </span>
            <Link
              href={localizePublicHref("/privacy", isEnUrl)}
              className="transition-colors hover:text-brass"
            >
              {t("privacy.title")}
            </Link>
          </nav>

          <p
            data-testid="footer-developer-credit"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
          >
            <span>{t("footer.madePrefix")}</span>{" "}
            <bdi
              dir="ltr"
              className="font-heading font-bold tracking-wider text-primary dark:text-brass"
            >
              {t("footer.madeBrand")}
            </bdi>
          </p>
        </div>
      </div>
    </footer>
  );
}
