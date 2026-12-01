"use client";

import {
  Bell,
  Calendar,
  ChevronDown,
  LogOut,
  MessagesSquare,
  Settings,
  Shield,
  User as UserIcon,
} from "lucide-react";
import type { Session } from "next-auth";
import { signOut } from "next-auth/react";
import Link from "next/link";

import { RoleBadge } from "@/components/common/role-badge";
import { UserAvatar } from "@/components/common/user-avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { clearLegacyBookingState } from "@/lib/booking-state";
import { cn } from "@/lib/utils";

function ChatUnreadBadge({
  count,
  label,
  testId = "navbar-chat-badge",
}: {
  count: number;
  label: string;
  testId?: string;
}) {
  if (count <= 0) return null;
  return (
    <span
      data-testid={testId}
      aria-label={label}
      className="ms-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-brass px-1.5 py-0.5 text-[11px] font-bold leading-none text-night shadow-sm"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function GlassNavbarUserMenu({
  user,
  transparentTop,
  chatEnabled,
  privateUnread,
  notificationsUnread,
  t,
}: {
  user: NonNullable<Session["user"]>;
  transparentTop: boolean;
  chatEnabled: boolean;
  privateUnread: number;
  notificationsUnread: number;
  t: (key: string) => string;
}) {
  const dropdownUnread = (chatEnabled ? privateUnread : 0) + notificationsUnread;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-testid="navbar-user-menu-btn"
          aria-label={
            dropdownUnread > 0
              ? `${t("nav.userMenu")} (${t("nav.totalUnreadLabel").replace("{count}", String(dropdownUnread))})`
              : t("nav.userMenu")
          }
          className={cn(
            "relative hidden sm:inline-flex items-center gap-1.5 rounded-full p-1 outline-none transition-all hover:ring-2 hover:ring-primary/40 focus-visible:ring-2 focus-visible:ring-primary",
            transparentTop
              ? "bg-foreground/10 text-foreground dark:bg-white/10 dark:text-white"
              : "bg-muted/70 text-foreground border border-border/60",
          )}
        >
          <UserAvatar
            user={user}
            size="sm"
            shape="circle"
            className="border-brass/25 ring-1 ring-primary/20"
          />
          {dropdownUnread > 0 ? (
            <span
              data-testid="navbar-avatar-unread-badge"
              className="absolute -top-1 -end-1 inline-flex min-w-4 h-4 items-center justify-center rounded-full bg-brass px-1 text-[10px] font-bold leading-none text-night ring-2 ring-background"
            >
              {dropdownUnread > 99 ? "99+" : dropdownUnread}
            </span>
          ) : null}
          <ChevronDown className="size-3.5 opacity-60 me-1" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-64 rounded-2xl border border-border/60 bg-popover/95 p-2 shadow-layered backdrop-blur-xl"
      >
        <DropdownMenuLabel className="px-3 py-2.5">
          <div className="flex items-center gap-3 mb-2">
            <UserAvatar user={user} size="md" shape="circle" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <p className="font-heading text-sm font-bold text-foreground truncate">
                  {user.name || t("nav.brand")}
                </p>
                <RoleBadge role={user.role || "USER"} size="sm" />
              </div>
              <p className="text-xs text-muted-foreground truncate font-sans">
                {user.email}
              </p>
            </div>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link
            href="/profile"
            data-testid="navbar-profile-link"
            className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors text-foreground hover:bg-primary/10 hover:text-primary"
          >
            <UserIcon className="size-4" />
            {t("nav.account")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link
            href="/profile#bookings"
            data-testid="navbar-bookings-link"
            className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors text-foreground hover:bg-primary/10 hover:text-primary"
          >
            <Calendar className="size-4" />
            {t("nav.myBookings")}
          </Link>
        </DropdownMenuItem>
        {chatEnabled ? (
          <DropdownMenuItem asChild>
            <Link
              href="/messages"
              data-testid="navbar-messages-link"
              className="flex cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors text-foreground hover:bg-primary/10 hover:text-primary"
            >
              <span className="flex items-center gap-2.5">
                <MessagesSquare className="size-4" />
                {t("nav.privateMessages")}
              </span>
              <ChatUnreadBadge
                testId="navbar-messages-badge"
                count={privateUnread}
                label={t("nav.privateMessagesUnread").replace(
                  "{count}",
                  String(privateUnread),
                )}
              />
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem asChild>
          <Link
            href="/notifications"
            data-testid="navbar-notifications-link"
            className="flex cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors text-foreground hover:bg-primary/10 hover:text-primary"
          >
            <span className="flex items-center gap-2.5">
              <Bell className="size-4" />
              {t("nav.notifications")}
            </span>
            <ChatUnreadBadge
              testId="navbar-notifications-badge"
              count={notificationsUnread}
              label={t("nav.unreadNotifications").replace(
                "{count}",
                String(notificationsUnread),
              )}
            />
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link
            href="/settings"
            data-testid="navbar-settings-link"
            className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors text-foreground hover:bg-primary/10 hover:text-primary"
          >
            <Settings className="size-4" />
            {t("nav.settings")}
          </Link>
        </DropdownMenuItem>
        {user.role === "ADMIN" || user.role === "MODERATOR" ? (
          <DropdownMenuItem asChild>
            <Link
              href="/admin"
              data-testid="navbar-admin-link"
              className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
            >
              <Shield className="size-4" />
              {t("nav.adminPortal")}
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          data-testid="navbar-logout-btn"
          onClick={() => {
            clearLegacyBookingState();
            signOut({ callbackUrl: "/login" });
          }}
          className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/10"
        >
          <LogOut className="size-4" />
          {t("nav.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
