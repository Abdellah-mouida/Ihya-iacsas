"use client";

import { ChevronLeft, ChevronRight, Home } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useLocale } from "@/i18n/locale-provider";
import { isEnglishPrefixedPath, localizePublicHref } from "@/lib/locale-links";
import { cn } from "@/lib/utils";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function Breadcrumbs({
  items,
  className,
}: {
  items: BreadcrumbItem[];
  className?: string;
}) {
  const { locale, t } = useLocale();
  const pathname = usePathname();
  const isEnUrl = isEnglishPrefixedPath(pathname);
  const Separator = locale === "ar" ? ChevronLeft : ChevronRight;

  return (
    <nav
      aria-label={t("breadcrumbs.ariaLabel")}
      data-testid="breadcrumbs"
      className={cn("mb-6 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground", className)}
    >
      <ol className="flex flex-wrap items-center gap-1.5">
        <li className="inline-flex items-center gap-1.5">
          <Link
            href={localizePublicHref("/", isEnUrl)}
            className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
          >
            <Home className="size-3.5" aria-hidden />
            <span>{t("breadcrumbs.home")}</span>
          </Link>
        </li>
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="inline-flex items-center gap-1.5">
              <Separator className="size-3.5 opacity-60" aria-hidden />
              {item.href && !isLast ? (
                <Link
                  href={localizePublicHref(item.href, isEnUrl)}
                  className="transition-colors hover:text-foreground"
                >
                  {item.label}
                </Link>
              ) : (
                <span aria-current={isLast ? "page" : undefined} className="font-semibold text-foreground">
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
