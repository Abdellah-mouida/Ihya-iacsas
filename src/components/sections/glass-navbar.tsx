"use client";

import dynamic from "next/dynamic";
import type { Session } from "next-auth";
import { useSession } from "next-auth/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronDown, Search } from "lucide-react";

import { LanguageSwitcher } from "@/components/common/language-switcher";
import { ThemeToggle } from "@/components/common/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLocale } from "@/i18n/locale-provider";
import {
  EVENT,
  IMAGES,
  PRIMARY_NAV_LINKS,
  SECONDARY_NAV_LINKS,
  hasNewEvent as staticHasNewEvent,
} from "@/lib/content";
import { isEnglishPrefixedPath, localizePublicHref, stripEnglishPrefix } from "@/lib/locale-links";
import { getPublicEvents } from "@/app/actions/events";
import { cn } from "@/lib/utils";

const LazyActiveNavPill = dynamic(
  () => import("./glass-navbar-pill").then((mod) => mod.ActiveNavPill),
  {
    ssr: false,
    loading: () => <span className="absolute inset-0 rounded-full bg-primary shadow-sm" />,
  },
);

const LazyMobileDrawer = dynamic(
  () => import("./glass-navbar-mobile-drawer").then((mod) => mod.GlassNavbarMobileDrawer),
  { ssr: false },
);

const LazyUserMenu = dynamic(
  () => import("./glass-navbar-user-menu").then((mod) => mod.GlassNavbarUserMenu),
  { ssr: false },
);

const LazySiteSearchDialog = dynamic(
  () => import("@/components/search/site-search-dialog").then((mod) => mod.SiteSearchDialog),
  { ssr: false },
);

/** Pulsing green dot shown on the Events link when a new event is bookable. */
function NewEventDot({ label }: { label: string }) {
  return (
    <span className="relative ms-1.5 inline-flex size-2.5" role="status" aria-label={label}>
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green opacity-70" />
      <span className="relative inline-flex size-2.5 rounded-full bg-green ring-2 ring-green/30" />
    </span>
  );
}

function ChatActivityDot({
  active,
  label,
  testId = "navbar-chat-dot",
}: {
  active: boolean;
  label: string;
  testId?: string;
}) {
  if (!active) return null;
  return (
    <span
      data-testid={testId}
      role="status"
      aria-label={label}
      className="relative ms-1.5 inline-flex size-2.5"
    >
      <span className="relative inline-flex size-2.5 rounded-full bg-brass ring-2 ring-brass/30" />
    </span>
  );
}

export function GlassNavbar({
  initialBookable = null,
  initialHasNewEvent = null,
  initialSession,
  initialChatEnabled = false,
}: {
  initialBookable?: boolean | null;
  initialHasNewEvent?: boolean | null;
  initialSession?: Session | null;
  initialChatEnabled?: boolean;
} = {}) {
  const { t, locale } = useLocale();
  const pathname = usePathname();
  const isAr = locale === "ar";
  const { data: clientSession, status } = useSession();
  const session = clientSession !== undefined ? clientSession : initialSession;
  const isAuthKnown = session !== undefined || status !== "loading";
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchMounted, setSearchMounted] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [pillMotionReady, setPillMotionReady] = useState(pathname !== "/");
  const [hasNewEvent, setHasNewEvent] = useState(initialHasNewEvent ?? staticHasNewEvent);
  const [chatEnabled, setChatEnabled] = useState(initialChatEnabled);
  const [publicUnread, setPublicUnread] = useState(0);
  const [privateUnread, setPrivateUnread] = useState(0);
  const [notificationsUnread, setNotificationsUnread] = useState(0);
  // Render nothing until known to eliminate button flicker:
  // Starts null (unknown), only renders when explicitly true.
  const [hasBookableEvents, setHasBookableEvents] = useState<boolean | null>(initialBookable);

  useEffect(() => {
    let mounted = true;
    const updateEvents = () => {
      getPublicEvents().then((res) => {
        if (!mounted) return;
        if (res.success && res.openEvents) {
          const unbookedEvents = res.openEvents.filter((e) => !e.userBookingStatus);
          const hasAny = unbookedEvents.length > 0;
          setHasNewEvent(hasAny);
          setHasBookableEvents(hasAny);
        } else if (res.success) {
          setHasNewEvent(res.hasNew);
          setHasBookableEvents(res.hasNew);
        } else {
          setHasBookableEvents(false);
        }
      });
    };

    if (initialBookable === null || session?.user?.id) {
      updateEvents();
    }
    window.addEventListener("ihyaa_booking_change", updateEvents);
    window.addEventListener("storage", updateEvents);

    let disposed = false;
    let releaseEvents: (() => void) | undefined;
    let unsubEvents: (() => void) | undefined;
    if (session?.user?.id) {
      void import("@/lib/chat/realtime/client").then(({ getChatRealtimeClient }) => {
        if (disposed) return;
        const client = getChatRealtimeClient();
        releaseEvents = client.acquire();
        client.connectNow();
        unsubEvents = client.onEvent((event) => {
          if (event.type === "events.changed" || event.type === "bookings.changed") {
            updateEvents();
          }
        });
      });
    }

    return () => {
      mounted = false;
      disposed = true;
      window.removeEventListener("ihyaa_booking_change", updateEvents);
      window.removeEventListener("storage", updateEvents);
      unsubEvents?.();
      releaseEvents?.();
    };
  }, [pathname, session?.user?.id, initialBookable]);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) {
      return;
    }

    let cancelled = false;
    let idleHandle: number | null = null;
    let timeoutHandle: number | null = null;

    const loadUnread = async () => {
      try {
        const [chatRes, notifRes] = await Promise.all([
          fetch("/api/chat/unread", { cache: "no-store" }),
          fetch("/api/notifications/summary", { cache: "no-store" }),
        ]);
        if (cancelled) return;
        if (notifRes.ok) {
          const notifData = (await notifRes.json()) as { unreadCount?: number };
          if (!cancelled && typeof notifData.unreadCount === "number") {
            setNotificationsUnread(Math.max(0, notifData.unreadCount));
          }
        }
        if (!chatRes.ok) {
          setChatEnabled(false);
          setPublicUnread(0);
          setPrivateUnread(0);
          return;
        }
        const data = (await chatRes.json()) as {
          publicUnread?: number;
          privateUnread?: number;
          pendingRequestsCount?: number;
          pendingInvitesCount?: number;
        };
        if (cancelled) return;
        setChatEnabled(true);
        setPublicUnread(
          pathname.startsWith("/chat") ? 0 : (data.publicUnread ?? 0),
        );
        setPrivateUnread(
          data.privateUnread ??
            (data.pendingRequestsCount ?? 0) + (data.pendingInvitesCount ?? 0),
        );
      } catch {
        // Silent network fallback
      }
    };

    const scheduleLoad = () => {
      if (initialChatEnabled) {
        void loadUnread();
        return;
      }
      if (typeof window.requestIdleCallback === "function") {
        idleHandle = window.requestIdleCallback(() => void loadUnread(), {
          timeout: 1200,
        });
      } else {
        timeoutHandle = window.setTimeout(() => void loadUnread(), 400);
      }
    };

    scheduleLoad();

    const onUnreadCustom = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          publicTotal?: number;
          privateTotal?: number;
          total?: number;
          count?: number;
        }>
      ).detail;
      let handled = false;
      if (typeof detail?.publicTotal === "number") {
        setChatEnabled(true);
        setPublicUnread(Math.max(0, detail.publicTotal));
        handled = true;
      }
      if (typeof detail?.privateTotal === "number") {
        setChatEnabled(true);
        setPrivateUnread(Math.max(0, detail.privateTotal));
        handled = true;
      }
      if (!handled) {
        const legacyCount =
          typeof detail?.total === "number" ? detail.total : detail?.count;
        if (typeof legacyCount === "number") {
          setChatEnabled(true);
          setPublicUnread(Math.max(0, legacyCount));
        } else {
          void loadUnread();
        }
      }
    };

    const onNotificationUnreadCustom = (event: Event) => {
      const detail = (event as CustomEvent<{ total?: number }>).detail;
      if (typeof detail?.total === "number") {
        setNotificationsUnread(Math.max(0, detail.total));
      }
    };

    window.addEventListener("ihyaa_chat_unread", onUnreadCustom);
    window.addEventListener("ihyaa_notifications_unread", onNotificationUnreadCustom);
    return () => {
      cancelled = true;
      window.removeEventListener("ihyaa_chat_unread", onUnreadCustom);
      window.removeEventListener(
        "ihyaa_notifications_unread",
        onNotificationUnreadCustom,
      );
      if (idleHandle !== null && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleHandle);
      }
      if (timeoutHandle !== null) {
        window.clearTimeout(timeoutHandle);
      }
    };
  }, [session?.user?.id, pathname, initialChatEnabled]);

  useEffect(() => {
    const userId = session?.user?.id;
    if (
      !userId ||
      !chatEnabled ||
      pathname.startsWith("/chat") ||
      pathname.startsWith("/messages")
    ) {
      return;
    }

    let disposed = false;
    let release: (() => void) | undefined;
    let unsubscribe: (() => void) | undefined;
    let unsubscribeReconnect: (() => void) | undefined;
    let timer: number | null = null;

    const connectIdle = () => {
      import("@/lib/chat/realtime/client")
        .then(({ getChatRealtimeClient }) => {
          if (disposed) return;
          const client = getChatRealtimeClient();
          release = client.acquire();
          client.connectNow();
          unsubscribeReconnect = client.onReconnect(() => {
            window.dispatchEvent(new CustomEvent("ihyaa_chat_unread"));
          });
          unsubscribe = client.onEvent((event) => {
            if (event.type === "public.activity") {
              if (event.senderId !== userId && !pathname.startsWith("/chat")) {
                setPublicUnread((prev) => Math.max(1, prev));
              }
              return;
            }
            if (
              event.type === "message.created" &&
              event.conversationType === "PUBLIC"
            ) {
              return;
            }
            if (
              event.type === "unread.sync" ||
              event.type === "message.created" ||
              event.type === "message.deleted" ||
              event.type === "friend.changed" ||
              event.type === "invite.received" ||
              event.type === "invite.updated" ||
              event.type === "member.changed"
            ) {
              window.dispatchEvent(new CustomEvent("ihyaa_chat_unread"));
            }
          });
          window.dispatchEvent(new CustomEvent("ihyaa_chat_unread"));
        })
        .catch(() => {});
    };

    timer = window.setTimeout(connectIdle, 1500);
    return () => {
      disposed = true;
      if (timer !== null) window.clearTimeout(timer);
      unsubscribe?.();
      unsubscribeReconnect?.();
      release?.();
    };
  }, [session?.user?.id, chatEnabled, pathname, t]);

  const isEnUrl = isEnglishPrefixedPath(pathname);
  const normalizedPathname = stripEnglishPrefix(pathname);

  const isActive = (href: string) =>
    href === "/"
      ? normalizedPathname === "/"
      : normalizedPathname === href || normalizedPathname.startsWith(`${href}/`);

  const hasActiveSecondary = SECONDARY_NAV_LINKS.some((link) => isActive(link.href));

  // Transparent at the very top of every page; background after scrolling.
  const transparentTop = !scrolled;

  // Close the mobile menu on route change
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setOpen(false));
    return () => window.cancelAnimationFrame(frame);
  }, [pathname]);

  // Top sentinel IntersectionObserver: transparent at top (scrollY = 0), glass after scrolling past 100px threshold
  useEffect(() => {
    let sentinel = document.getElementById("navbar-scroll-sentinel");
    if (!sentinel) {
      sentinel = document.createElement("div");
      sentinel.id = "navbar-scroll-sentinel";
      sentinel.style.position = "absolute";
      sentinel.style.top = "0px";
      sentinel.style.left = "0px";
      sentinel.style.width = "1px";
      sentinel.style.height = "100px";
      sentinel.style.pointerEvents = "none";
      sentinel.style.visibility = "hidden";
      sentinel.style.zIndex = "-1";
      document.body.prepend(sentinel);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        // When the 100px sentinel is intersecting the top viewport, we are at the top (< 100px scroll)
        setScrolled(!entry.isIntersecting);
      },
      { threshold: 0 }
    );

    observer.observe(sentinel);

    return () => {
      observer.disconnect();
    };
  }, []);

  // Lock scroll + Escape to close the mobile menu.
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Global Cmd/Ctrl+K shortcut for instant search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchMounted(true);
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <header
      className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-4"
    >
      <nav
        aria-label={t("nav.primaryNavAria")}
        className={cn(
          "relative z-20 mx-auto flex max-w-6xl items-center justify-between gap-2 rounded-[1.9rem] border px-3 transition-all duration-500 sm:gap-2.5 sm:px-4 xl:max-w-7xl",
          scrolled ? "py-1.5" : "py-2.5",
          transparentTop
            ? "border-transparent bg-transparent shadow-none backdrop-blur-0"
            : "border-border/60 bg-[var(--nav-bg,color-mix(in_oklch,var(--background)_80%,transparent))] [box-shadow:var(--nav-inner-shadow,none)] shadow-layered backdrop-blur-xl backdrop-saturate-150",
        )}
      >
        {/* subtle theme sheen inside the glass — only once it's glass */}
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 -z-10 rounded-[inherit] transition-opacity duration-500",
            transparentTop ? "opacity-0" : "opacity-[0.04] bg-[var(--main)]",
          )}
        />
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-6 top-0 -z-10 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent transition-opacity duration-500",
            transparentTop ? "opacity-0" : "opacity-100",
          )}
        />

        {/* Logo */}
        <Link
          href={localizePublicHref("/", isEnUrl)}
          className="group flex shrink-0 items-center gap-2 sm:gap-2.5"
          aria-label={t("nav.brand")}
        >
          <span className="relative shrink-0">
            <Image
              src={IMAGES.logoCircle}
              alt={t("nav.brand")}
              width={40}
              height={40}
              className="size-9 object-contain transition-transform duration-300 group-hover:scale-105 sm:size-10"
            />
          </span>
          <span
            className={cn(
              "whitespace-nowrap font-heading text-base font-bold transition-colors duration-300 xl:text-xl",
              transparentTop
                ? "text-foreground dark:text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.25)]"
                : "text-foreground dark:text-gradient-brass",
            )}
          >
            {t("nav.brand")}
          </span>
        </Link>

        {/* Desktop links: Primary links inline on lg+, Secondary links inline on xl+ (when signed out or spacious) and grouped in "More" on lg–xl */}
        <ul
          className="hidden min-w-0 items-center gap-0.5 lg:flex xl:gap-1"
          role="menubar"
          onPointerEnter={() => setPillMotionReady(true)}
          onFocusCapture={() => setPillMotionReady(true)}
        >
          {PRIMARY_NAV_LINKS.map((link) => {
            const active = isActive(link.href);
            const showDot = Boolean(link.indicator) && hasNewEvent;
            return (
              <li key={link.href} className="relative shrink-0" role="none">
                <Link
                  href={localizePublicHref(link.href, isEnUrl)}
                  role="menuitem"
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex items-center whitespace-nowrap rounded-full px-2 py-1.5 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:px-3",
                    active
                      ? "text-primary-foreground dark:text-primary-foreground"
                      : transparentTop
                      ? "text-foreground/85 hover:bg-foreground/5 hover:text-foreground dark:text-white/90 dark:hover:bg-white/10 dark:hover:text-white"
                      : "text-foreground/80 hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  {active ? (
                    pillMotionReady ? (
                      <LazyActiveNavPill />
                    ) : (
                      <span className="absolute inset-0 rounded-full bg-primary shadow-sm" />
                    )
                  ) : null}
                  <span className="relative z-10 flex items-center">
                    {t(link.key)}
                    {showDot ? <NewEventDot label={t("nav.newEvent")} /> : null}
                  </span>
                </Link>
              </li>
            );
          })}

            {SECONDARY_NAV_LINKS.map((link) => {
            const active = isActive(link.href);
            return (
              <li key={link.href} className="relative hidden shrink-0 2xl:block" role="none">
                <Link
                  href={localizePublicHref(link.href, isEnUrl)}
                  role="menuitem"
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex items-center whitespace-nowrap rounded-full px-2 py-1.5 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:px-3",
                    active
                      ? "text-primary-foreground dark:text-primary-foreground"
                      : transparentTop
                      ? "text-foreground/85 hover:bg-foreground/5 hover:text-foreground dark:text-white/90 dark:hover:bg-white/10 dark:hover:text-white"
                      : "text-foreground/80 hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  {active ? (
                    pillMotionReady ? (
                      <LazyActiveNavPill />
                    ) : (
                      <span className="absolute inset-0 rounded-full bg-primary shadow-sm" />
                    )
                  ) : null}
                  <span className="relative z-10 flex items-center">
                    {t(link.key)}
                  </span>
                </Link>
              </li>
            );
          })}

          {/* Medium/Standard desktop ("More" dropdown for secondary pages on lg .. <2xl) */}
          <li className="relative shrink-0 2xl:hidden" role="none">
            <DropdownMenu dir={isAr ? "rtl" : "ltr"}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  data-testid="navbar-more-btn"
                  aria-label={t("nav.moreAria")}
                  className={cn(
                    "relative inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1.5 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:px-3",
                    hasActiveSecondary
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : transparentTop
                      ? "text-foreground/85 hover:bg-foreground/5 hover:text-foreground dark:text-white/90 dark:hover:bg-white/10 dark:hover:text-white"
                      : "text-foreground/80 hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  <span>{t("nav.more")}</span>
                  <ChevronDown className="size-3.5 opacity-75" aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align={isAr ? "start" : "end"}
                sideOffset={10}
                data-testid="navbar-more-menu"
                className="w-48 rounded-2xl border border-border/70 bg-popover/95 p-1.5 text-popover-foreground shadow-layered backdrop-blur-xl"
              >
                {SECONDARY_NAV_LINKS.map((link) => {
                  const active = isActive(link.href);
                  return (
                    <DropdownMenuItem key={link.href} asChild>
                      <Link
                        href={localizePublicHref(link.href, isEnUrl)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold transition-colors",
                          active
                            ? "bg-primary/15 text-primary dark:text-brass"
                            : "text-foreground hover:bg-muted/70",
                        )}
                      >
                        <span>{t(link.key)}</span>
                      </Link>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          </li>

          {session?.user && chatEnabled ? (
            <li className="relative shrink-0" role="none">
              <Link
                href="/chat"
                role="menuitem"
                data-testid="navbar-chat-link"
                aria-current={isActive("/chat") ? "page" : undefined}
                className={cn(
                  "relative flex items-center whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive("/chat")
                    ? "text-primary-foreground dark:text-primary-foreground"
                    : transparentTop
                    ? "text-foreground/85 hover:bg-foreground/5 hover:text-foreground dark:text-white/90 dark:hover:bg-white/10 dark:hover:text-white"
                    : "text-foreground/80 hover:bg-muted/60 hover:text-foreground",
                )}
              >
                {isActive("/chat") ? (
                  pillMotionReady ? (
                    <LazyActiveNavPill />
                  ) : (
                    <span className="absolute inset-0 rounded-full bg-primary shadow-sm" />
                  )
                ) : null}
                <span className="relative z-10 flex items-center">
                  {t("nav.chat")}
                  <ChatActivityDot
                    active={publicUnread > 0 && !isActive("/chat")}
                    label={t("nav.chatActivity")}
                  />
                </span>
              </Link>
            </li>
          ) : null}
        </ul>

        {/* Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            data-testid="navbar-search-btn"
            onClick={() => {
              setSearchMounted(true);
              setSearchOpen(true);
            }}
            title={t("search.openSearch")}
            aria-label={t("search.openSearch")}
            className={cn(
              "inline-flex size-9 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-10",
              transparentTop
                ? "border-border/40 bg-background/40 text-foreground hover:bg-background/70 dark:border-white/25 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                : "border-border/60 bg-background/80 text-foreground hover:border-brass/50 hover:text-[var(--main)]",
            )}
          >
            <Search className="size-4" aria-hidden />
          </button>

          {/* Theme & Language Switchers: ONLY rendered when signed out */}
          {!session?.user ? (
            <>
              <LanguageSwitcher
                variant="compact"
                className="hidden sm:inline-flex"
                onDark={transparentTop}
              />
              <ThemeToggle onDark={transparentTop} />
            </>
          ) : null}

            {hasBookableEvents === true ? (
              <Button
                asChild
                data-testid="navbar-book-btn"
                className={cn(
                  "bg-brass-gradient hidden h-9 shrink-0 whitespace-nowrap rounded-full px-3.5 text-sm font-semibold text-night transition-all hover:-translate-y-0.5 hover:opacity-95 sm:inline-flex sm:h-10 xl:px-5",
                  transparentTop ? "shadow-none" : "shadow-layered",
                )}
              >
                <Link href={EVENT.bookHref}>{t("nav.book")}</Link>
              </Button>
            ) : null}

          {/* Desktop Auth State / User Menu */}
          {isAuthKnown ? (
            session?.user ? (
              <LazyUserMenu
                user={session.user}
                transparentTop={transparentTop}
                chatEnabled={chatEnabled}
                privateUnread={privateUnread}
                notificationsUnread={notificationsUnread}
                t={t}
              />
            ) : (
              <div className="hidden shrink-0 items-center gap-1.5 md:inline-flex">
                <Link
                  href="/login"
                  data-testid="navbar-login-btn"
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10 xl:px-3.5",
                    transparentTop
                      ? "text-foreground/90 hover:bg-foreground/5 hover:text-foreground dark:text-white/90 dark:hover:bg-white/10 dark:hover:text-white"
                      : "text-foreground/85 hover:bg-muted/70 hover:text-foreground",
                  )}
                >
                  {t("nav.login")}
                </Link>
                <Link
                  href="/signup"
                  data-testid="navbar-signup-btn"
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-3 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10 xl:px-5",
                    "bg-primary text-primary-foreground shadow-sm hover:opacity-92",
                  )}
                >
                  {t("nav.signup")}
                </Link>
              </div>
            )
          ) : (
            <div className="hidden shrink-0 md:block size-9 rounded-full bg-muted/40 animate-pulse" />
          )}

          {/* Animated hamburger */}
          <button
            type="button"
            data-testid="navbar-mobile-menu-btn"
            onClick={() => {
              setDrawerMounted(true);
              setOpen((o) => !o);
            }}
            aria-label={t("nav.menu")}
            aria-expanded={open}
            className={cn(
              "relative grid size-10 shrink-0 place-items-center rounded-full transition-all duration-300 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden",
              transparentTop
                ? "text-foreground dark:text-white"
                : "glass text-foreground",
            )}
          >
            {session?.user &&
            (chatEnabled
              ? (publicUnread > 0 && !isActive("/chat") ? 1 : 0) + privateUnread
              : 0) +
              notificationsUnread >
              0 ? (
              <span
                data-testid="navbar-mobile-unread-dot"
                className="absolute top-1.5 end-1.5 size-2.5 rounded-full bg-brass ring-2 ring-background"
              />
            ) : null}
            <span className="relative block size-5 text-current">
              <span
                className={cn(
                  "absolute inset-x-0 top-1/2 -mt-px h-0.5 rounded-full bg-current transition-transform duration-200",
                  open ? "translate-y-0 rotate-45" : "-translate-y-1.5 rotate-0",
                )}
              />
              <span
                className={cn(
                  "absolute inset-x-0 top-1/2 -mt-px h-0.5 rounded-full bg-current transition-opacity duration-200",
                  open ? "opacity-0" : "opacity-100",
                )}
              />
              <span
                className={cn(
                  "absolute inset-x-0 top-1/2 -mt-px h-0.5 rounded-full bg-current transition-transform duration-200",
                  open ? "translate-y-0 -rotate-45" : "translate-y-1.5 rotate-0",
                )}
              />
            </span>
          </button>
        </div>
      </nav>

      {/* Mobile menu */}
      {drawerMounted ? (
        <LazyMobileDrawer
          open={open}
          onClose={() => setOpen(false)}
          onOpenSearch={() => {
            setOpen(false);
            setSearchMounted(true);
            setSearchOpen(true);
          }}
          session={session}
          isAuthKnown={isAuthKnown}
          chatEnabled={chatEnabled}
          publicUnread={isActive("/chat") ? 0 : publicUnread}
          privateUnread={privateUnread}
          notificationsUnread={notificationsUnread}
          hasNewEvent={hasNewEvent}
          hasBookableEvents={hasBookableEvents}
          isActive={isActive}
          t={t}
        />
      ) : null}

      {searchMounted ? (
        <LazySiteSearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
      ) : null}
    </header>
  );
}
