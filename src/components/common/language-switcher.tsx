"use client";

import { Languages } from "lucide-react";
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
}: {
  className?: string;
  onDark?: boolean;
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

  return (
    <button
      type="button"
      data-testid="language-switcher-btn"
      onClick={handleToggle}
      aria-label={`${t("lang.toggle")}: ${t("lang.switchTo")}`}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-semibold transition-all duration-300 hover:scale-105 hover:text-brass focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        onDark
          ? "text-foreground dark:text-white/90 hover:text-brass dark:hover:text-white"
          : "glass text-foreground/85 hover:text-foreground",
        className,
      )}
    >
      <Languages className="size-4" />
      <span>{t("lang.switchTo")}</span>
    </button>
  );
}
