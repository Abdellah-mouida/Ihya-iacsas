"use client";

import { Moon, Sun, Check } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { useLocale } from "@/i18n/locale-provider";
import { cn } from "@/lib/utils";
import { ThemeDto, BUILT_IN_THEMES } from "@/lib/theme-constants";

export function ThemeToggle({
  className,
  onDark = false,
}: {
  className?: string;
  onDark?: boolean;
}) {
  const { setTheme, theme } = useTheme();
  const { locale, t } = useLocale();
  const isAr = locale === "ar";
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const [themesList, setThemesList] = useState<ThemeDto[]>(() =>
    BUILT_IN_THEMES.map((b, idx) => ({
      id: `builtin-${idx}`,
      slug: b.slug,
      nameAr: b.nameAr,
      nameEn: b.nameEn,
      mode: b.mode as "light" | "dark",
      tokens: b.tokens,
      enabled: b.enabled,
      builtIn: b.builtIn,
      createdAt: "",
      updatedAt: "",
    })),
  );

  const [themesLoaded, setThemesLoaded] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const loadCustomThemes = () => {
    if (themesLoaded) return;
    setThemesLoaded(true);
    fetch("/api/themes")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.themes) && data.themes.length > 0) {
          setThemesList(data.themes);
        }
      })
      .catch(() => {});
  };

  const selectTheme = (th: ThemeDto) => {
    setTheme(th.mode === "dark" ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", th.slug);
    try {
      localStorage.setItem("ihyaa-theme", th.slug);
      // eslint-disable-next-line react-hooks/immutability
      document.cookie = `ihyaa-theme=${th.slug}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {}
    setOpen(false);
  };

  const currentSlug =
    typeof document !== "undefined"
      ? document.documentElement.getAttribute("data-theme") || (theme === "dark" ? "black" : "light")
      : theme === "dark"
        ? "black"
        : "light";

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        aria-label={t("theme.toggle")}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid="navbar-theme-toggle"
        onClick={() => {
          const next = !open;
          if (next) loadCustomThemes();
          setOpen(next);
        }}
        className={cn(
          "group relative inline-flex size-10 items-center justify-center rounded-full transition-all duration-300 hover:scale-110 hover:text-brass focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          onDark
            ? "text-foreground dark:text-white/90 hover:text-brass dark:hover:text-white"
            : "glass text-foreground/85 hover:text-foreground",
          className,
        )}
      >
        {mounted ? (
          theme === "dark" ? (
            <Moon className="size-5" />
          ) : (
            <Sun className="size-5" />
          )
        ) : (
          <span className="size-5" />
        )}
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute end-0 top-full z-50 mt-2 w-48 rounded-2xl border border-border/70 bg-popover/95 p-1.5 text-popover-foreground shadow-layered backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150"
        >
          {themesList.map((th) => {
            const isSelected = currentSlug === th.slug;
            const bg =
              (th.tokens as Record<string, string>)?.["--background"] ||
              (th.mode === "dark" ? "#111" : "#fff");

            return (
              <button
                key={th.slug}
                type="button"
                role="menuitem"
                data-testid={`theme-option-${th.slug}`}
                onClick={() => selectTheme(th)}
                className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-start text-sm font-semibold transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:outline-none"
              >
                <span className="flex items-center gap-2.5">
                  <span
                    className="size-3.5 rounded-full border border-black/10 dark:border-white/20 shadow-xs"
                    style={{ backgroundColor: bg }}
                  />
                  <span className="font-heading text-xs">
                    {isAr ? th.nameAr : th.nameEn}
                  </span>
                </span>
                {isSelected ? <Check className="size-4 text-primary" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
