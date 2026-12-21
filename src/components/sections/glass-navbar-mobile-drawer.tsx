"use client";

import { AnimatePresence, LazyMotion, m } from "framer-motion";
import { Bell, ChevronLeft, LogOut, MessagesSquare, Search, Shield } from "lucide-react";
import type { Session } from "next-auth";
import { signOut } from "next-auth/react";
import Link from "next/link";

import { usePathname } from "next/navigation";
import { LanguageSwitcher } from "@/components/common/language-switcher";
import { ThemeToggle } from "@/components/common/theme-toggle";
import { UserAvatar } from "@/components/common/user-avatar";
import { Button } from "@/components/ui/button";
import { clearLegacyBookingState } from "@/lib/booking-state";
import { EVENT, NAV_LINKS } from "@/lib/content";
import { isEnglishPrefixedPath, localizePublicHref } from "@/lib/locale-links";
import { EASE, fadeUp, staggerContainer } from "@/lib/motion";
import { cn } from "@/lib/utils";

const loadMotionFeatures = () => import("framer-motion").then((mod) => mod.domMax);

export function GlassNavbarMobileDrawer({
  open,
  onClose,
  onOpenSearch,
  session,
  isAuthKnown,
  chatEnabled,
  publicUnread,
  privateUnread,
  notificationsUnread,
  hasNewEvent,
  hasBookableEvents,
  isActive,
  t,
}: {
  open: boolean;
  onClose: () => void;
  onOpenSearch?: () => void;
  session: Session | null | undefined;
  isAuthKnown: boolean;
  chatEnabled: boolean;
  publicUnread: number;
  privateUnread: number;
  notificationsUnread: number;
  hasNewEvent: boolean;
  hasBookableEvents: boolean | null;
  isActive: (href: string) => boolean;
  t: (key: string) => string;
}) {
  const pathname = usePathname();
  const isEnUrl = isEnglishPrefixedPath(pathname);
  return (
    <LazyMotion features={loadMotionFeatures}>
      <AnimatePresence>
        {open ? (
          <>
            <m.div
              key="overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
              className="fixed inset-0 z-0 bg-night/40 backdrop-blur-sm lg:hidden"
            />
            <m.div
              key="panel"
              role="dialog"
              aria-label={t("nav.menu")}
              data-testid="navbar-mobile-drawer"
              initial={{ opacity: 0, y: -16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.98 }}
              transition={{ duration: 0.3, ease: EASE }}
              className="glass-strong absolute inset-x-3 top-[4.5rem] z-10 origin-top rounded-[1.75rem] p-4 shadow-layered sm:inset-x-4 lg:hidden"
            >
              <m.ul
                variants={staggerContainer(0.06)}
                initial="hidden"
                animate="show"
                className="flex flex-col gap-1"
              >
                {onOpenSearch ? (
                  <m.li variants={fadeUp} className="mb-1">
                    <button
                      type="button"
                      data-testid="navbar-mobile-search-btn"
                      onClick={onOpenSearch}
                      className="flex w-full items-center justify-between rounded-2xl border border-border/60 bg-muted/40 px-4 py-3 text-base font-semibold text-foreground transition-colors hover:bg-muted/70"
                    >
                      <span className="flex items-center gap-2.5">
                        <Search className="size-4 text-[var(--main)]" aria-hidden />
                        <span>{t("search.openSearch")}</span>
                      </span>
                      <ChevronLeft className="size-4 opacity-40 rtl:rotate-180" />
                    </button>
                  </m.li>
                ) : null}

                {session?.user ? (
                  <m.li variants={fadeUp} className="mb-2">
                    <Link
                      href="/profile"
                      onClick={onClose}
                      data-testid="navbar-mobile-profile-link"
                      className="flex items-center justify-between rounded-2xl border border-border/60 bg-muted/40 p-3 transition-colors hover:bg-muted/70"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          user={session.user}
                          size="md"
                          shape="circle"
                          className="border-brass/25 ring-1 ring-primary/20 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-heading text-sm font-bold text-foreground truncate">
                            {session.user.name || t("nav.brand")}
                          </p>
                          <p className="text-xs text-muted-foreground truncate font-sans">
                            {session.user.email}
                          </p>
                        </div>
                      </div>
                      <ChevronLeft className="size-4 opacity-40 rtl:rotate-180" />
                    </Link>
                  </m.li>
                ) : null}

                {NAV_LINKS.map((link) => {
                  const active = isActive(link.href);
                  const showDot = Boolean(link.indicator) && hasNewEvent;
                  return (
                    <m.li key={link.href} variants={fadeUp}>
                      <Link
                        href={localizePublicHref(link.href, isEnUrl)}
                        onClick={onClose}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex items-center justify-between rounded-2xl px-4 py-3 text-lg font-semibold transition-colors",
                          active
                            ? "bg-primary text-primary-foreground font-bold shadow-sm"
                            : "text-foreground/85 hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <span className="flex items-center">
                          {t(link.key)}
                          {showDot ? (
                            <span
                              className="relative ms-1.5 inline-flex size-2.5"
                              role="status"
                              aria-label={t("nav.newEvent")}
                            >
                              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green opacity-70" />
                              <span className="relative inline-flex size-2.5 rounded-full bg-green ring-2 ring-green/30" />
                            </span>
                          ) : null}
                        </span>
                        <ChevronLeft className="size-4 opacity-40 rtl:rotate-180" />
                      </Link>
                    </m.li>
                  );
                })}

                {session?.user && chatEnabled ? (
                  <m.li variants={fadeUp}>
                    <Link
                      href="/chat"
                      data-testid="navbar-mobile-chat-link"
                      onClick={onClose}
                      aria-current={isActive("/chat") ? "page" : undefined}
                      className={cn(
                        "flex items-center justify-between rounded-2xl px-4 py-3 text-lg font-semibold transition-colors",
                        isActive("/chat")
                          ? "bg-primary text-primary-foreground font-bold shadow-sm"
                          : "text-foreground/85 hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <span className="flex items-center">
                        {t("nav.chat")}
                        {publicUnread > 0 ? (
                          <span
                            data-testid="navbar-mobile-chat-dot"
                            role="status"
                            aria-label={t("nav.chatActivity")}
                            className="relative ms-1.5 inline-flex size-2.5"
                          >
                            <span className="relative inline-flex size-2.5 rounded-full bg-brass ring-2 ring-brass/30" />
                          </span>
                        ) : null}
                      </span>
                      <ChevronLeft className="size-4 opacity-40 rtl:rotate-180" />
                    </Link>
                  </m.li>
                ) : null}

                {session?.user && chatEnabled ? (
                  <m.li variants={fadeUp}>
                    <Link
                      href="/messages"
                      data-testid="navbar-mobile-messages-link"
                      onClick={onClose}
                      aria-current={isActive("/messages") ? "page" : undefined}
                      className={cn(
                        "flex items-center justify-between rounded-2xl px-4 py-3 text-lg font-semibold transition-colors",
                        isActive("/messages")
                          ? "bg-primary text-primary-foreground font-bold shadow-sm"
                          : "text-foreground/85 hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <MessagesSquare className="size-4" />
                        {t("nav.privateMessages")}
                        {privateUnread > 0 ? (
                          <span
                            data-testid="navbar-messages-badge"
                            aria-label={t("nav.privateMessagesUnread").replace(
                              "{count}",
                              String(privateUnread),
                            )}
                            className="ms-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-brass px-1.5 py-0.5 text-[11px] font-bold leading-none text-night shadow-sm"
                          >
                            {privateUnread > 99 ? "99+" : privateUnread}
                          </span>
                        ) : null}
                      </span>
                      <ChevronLeft className="size-4 opacity-40 rtl:rotate-180" />
                    </Link>
                  </m.li>
                ) : null}

                {session?.user ? (
                  <m.li variants={fadeUp}>
                    <Link
                      href="/notifications"
                      data-testid="navbar-mobile-notifications-link"
                      onClick={onClose}
                      aria-current={isActive("/notifications") ? "page" : undefined}
                      className={cn(
                        "flex items-center justify-between rounded-2xl px-4 py-3 text-lg font-semibold transition-colors",
                        isActive("/notifications")
                          ? "bg-primary text-primary-foreground font-bold shadow-sm"
                          : "text-foreground/85 hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <Bell className="size-4" />
                        {t("nav.notifications")}
                        {notificationsUnread > 0 ? (
                          <span
                            data-testid="navbar-notifications-badge"
                            aria-label={t("nav.unreadNotifications").replace(
                              "{count}",
                              String(notificationsUnread),
                            )}
                            className="ms-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-brass px-1.5 py-0.5 text-[11px] font-bold leading-none text-night shadow-sm"
                          >
                            {notificationsUnread > 99 ? "99+" : notificationsUnread}
                          </span>
                        ) : null}
                      </span>
                      <ChevronLeft className="size-4 opacity-40 rtl:rotate-180" />
                    </Link>
                  </m.li>
                ) : null}
              </m.ul>

              <div className="mt-3 flex flex-col gap-2.5 border-t border-border/60 pt-3">
                {!session?.user ? (
                  <div className="flex items-center gap-2">
                    <LanguageSwitcher className="flex-1 justify-center" />
                    <ThemeToggle />
                    {hasBookableEvents === true ? (
                      <Button
                        asChild
                        data-testid="navbar-book-btn-mobile"
                        className="bg-brass-gradient h-11 flex-1 rounded-full font-semibold text-night"
                      >
                        <Link href={EVENT.bookHref} onClick={onClose}>
                          {t("nav.book")}
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                ) : hasBookableEvents === true ? (
                  <Button
                    asChild
                    data-testid="navbar-book-btn-mobile"
                    className="bg-brass-gradient h-11 w-full rounded-full font-semibold text-night"
                  >
                    <Link href={EVENT.bookHref} onClick={onClose}>
                      {t("nav.book")}
                    </Link>
                  </Button>
                ) : null}

                {session?.user ? (
                  <>
                    {session.user.role === "ADMIN" || session.user.role === "MODERATOR" ? (
                      <Button
                        asChild
                        variant="outline"
                        data-testid="navbar-mobile-admin-btn"
                        className="h-11 w-full rounded-2xl border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                      >
                        <Link href="/admin" onClick={onClose}>
                          <Shield className="size-4 me-2" />
                          {t("nav.adminPortal")}
                        </Link>
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      data-testid="navbar-mobile-logout-btn"
                      onClick={() => {
                        onClose();
                        clearLegacyBookingState();
                        signOut({ callbackUrl: "/login" });
                      }}
                      className="h-11 w-full rounded-2xl border-destructive/30 text-destructive hover:bg-destructive/10"
                    >
                      <LogOut className="size-4 me-2" />
                      {t("nav.signOut")}
                    </Button>
                  </>
                ) : isAuthKnown ? (
                  <div className="flex w-full items-center gap-2">
                    <Button
                      asChild
                      variant="outline"
                      data-testid="navbar-mobile-login-btn"
                      className="h-11 flex-1 rounded-2xl font-semibold"
                    >
                      <Link href="/login" onClick={onClose}>
                        {t("nav.login")}
                      </Link>
                    </Button>
                    <Button
                      asChild
                      data-testid="navbar-mobile-signup-btn"
                      className="h-11 flex-1 rounded-2xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90"
                    >
                      <Link href="/signup" onClick={onClose}>
                        {t("nav.signup")}
                      </Link>
                    </Button>
                  </div>
                ) : null}
              </div>
            </m.div>
          </>
        ) : null}
      </AnimatePresence>
    </LazyMotion>
  );
}
