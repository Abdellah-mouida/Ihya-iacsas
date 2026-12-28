"use client";

import { Globe } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";

import { useLocale } from "@/i18n/locale-provider";
import {
  isEnglishPrefixedPath,
  isLocalizablePublicPath,
  localizePublicHref,
  stripEnglishPrefix,
} from "@/lib/locale-links";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({
  className,
  onDark = false,
  variant = "full",
}: {
  className?: string;
  onDark?: boolean;
  variant?: "compact" | "full";
}) {
  const { toggleLocale, setLocale, explicitLocale, locale, t } = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  const handleToggle = () => {
    const search = typeof window !== "undefined" ? window.location.search : "";
    if (explicitLocale === "en" || isEnglishPrefixedPath(pathname)) {
      window.localStorage.setItem("ihyaa-locale", "ar");
      document.cookie = "ihyaa-locale=ar; path=/; max-age=31536000; SameSite=Lax";
      setLocale("ar");
      router.push(`${stripEnglishPrefix(pathname)}${search}`);
      return;
    }

    if (locale === "ar" && isLocalizablePublicPath(pathname)) {
      window.localStorage.setItem("ihyaa-locale", "en");
      document.cookie = "ihyaa-locale=en; path=/; max-age=31536000; SameSite=Lax";
      setLocale("en");
      router.push(`${localizePublicHref(pathname, true)}${search}`);
      return;
    }

    toggleLocale();
  };

  const isCompact = variant === "compact";
  const currentCode = locale === "ar" ? t("lang.codeAr") : t("lang.codeEn");
  const targetLabel = t("lang.switchTo");
  const accessibleLabel = isCompact
    ? `${currentCode} — ${t("lang.toggle")}: ${targetLabel}`
    : `${t("lang.toggle")}: ${targetLabel}`;

  return (
    <button
      type="button"
      data-testid="language-switcher-btn"
      onClick={handleToggle}
      aria-label={accessibleLabel}
      title={accessibleLabel}
      className={cn(
        "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full font-semibold transition-all duration-200 hover:text-brass focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        isCompact
          ? "h-9 gap-1.5 px-2.5 text-xs sm:h-10 sm:px-3"
          : "h-10 gap-2 px-3.5 text-sm hover:scale-105",
        onDark
          ? "border border-border/40 bg-background/40 text-foreground hover:bg-background/70 dark:border-white/25 dark:bg-white/10 dark:text-white/95 dark:hover:bg-white/20"
          : "glass text-foreground/85 hover:text-foreground",
        className,
      )}
    >
      <Globe className="size-4 shrink-0" aria-hidden />
      {isCompact ? (
        <span dir="ltr" className="font-mono text-[11px] font-bold tracking-wide">
          {currentCode}
        </span>
      ) : (
        <span>{targetLabel}</span>
      )}
    </button>
  );
}
