"use client";

import dynamic from "next/dynamic";
import { ThemeProvider } from "next-themes";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { SessionProvider, useSession } from "next-auth/react";
import type { ToasterProps } from "sonner";

import { LocaleProvider, useLocale, type Locale } from "@/i18n/locale-provider";
import {
  installGlobalNetworkListeners,
  setNetworkMessages,
} from "@/lib/network-status";
import {
  capturePostHogEvent,
  consumeOAuthLoginPending,
  getClientPostHogConfig,
  identifyPostHogUser,
  resetPostHogUser,
} from "@/lib/posthog-client";
import type { toast as ToastType } from "@/lib/toast";

const LazyNotificationRealtimeBridge = dynamic(
  () =>
    import("@/components/notifications/notification-realtime-bridge").then(
      (m) => m.NotificationRealtimeBridge,
    ),
  { ssr: false },
);

function SignedInRealtimeBridge() {
  const { status } = useSession();
  if (status !== "authenticated") return null;
  return <LazyNotificationRealtimeBridge />;
}

function PostHogSessionIdentification() {
  const { data: session, status } = useSession();
  const user = session?.user;
  const identifiedUserId = useRef<string | null>(null);

  useEffect(() => {
    if (!getClientPostHogConfig()) return;
    const userId = user?.id?.trim();

    if (status === "authenticated" && user && userId) {
      if (identifiedUserId.current && identifiedUserId.current !== userId) {
        void resetPostHogUser();
      }

      if (identifiedUserId.current !== userId) {
        void identifyPostHogUser(userId, user.role ? { role: user.role } : undefined);
        identifiedUserId.current = userId;
      }

      const pendingOAuth = consumeOAuthLoginPending();
      if (pendingOAuth) {
        void capturePostHogEvent(
          "user_logged_in",
          { method: pendingOAuth },
          { sendInstantly: true },
        );
      }
      return;
    }

    if (status === "unauthenticated" && identifiedUserId.current) {
      void resetPostHogUser();
      identifiedUserId.current = null;
    }
  }, [status, user]);

  return null;
}

function NetworkStatusListener() {
  const { t } = useLocale();
  const noInternet = t("common.noInternet");
  const backOnline = t("common.backOnline");

  useEffect(() => {
    setNetworkMessages({ noInternet, backOnline });
  }, [noInternet, backOnline]);

  useEffect(() => {
    return installGlobalNetworkListeners();
  }, []);

  return null;
}

export function Providers({
  children,
  nonce,
  initialLocale = "ar",
  explicitLocale,
}: {
  children: ReactNode;
  nonce?: string;
  initialLocale?: Locale;
  explicitLocale?: Locale;
}) {
  const [ToasterComp, setToasterComp] = useState<ComponentType<ToasterProps> | null>(null);

  // Load toast + toaster together after initial paint without blocking critical bundle
  useEffect(() => {
    let active = true;
    let loaded = false;
    const attach = () => {
      if (loaded) return;
      loaded = true;
      void import("@/components/common/toast-runtime")
        .then((m) => {
          if (!active) return;
          setToasterComp(() => m.Toaster);
          if (typeof window !== "undefined") {
            (window as unknown as { __IHYAA_TOAST__?: typeof ToastType }).__IHYAA_TOAST__ = m.toast;
          }
        })
        .catch(() => {
          loaded = false;
        });
    };
    const onToastDemand = () => attach();
    window.addEventListener("ihyaa:mount-toaster", onToastDemand, { once: true });
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(attach, { timeout: 2500 });
      return () => {
        active = false;
        window.removeEventListener("ihyaa:mount-toaster", onToastDemand);
        window.cancelIdleCallback(id);
      };
    }
    const timer = globalThis.setTimeout(attach, 900);
    return () => {
      active = false;
      window.removeEventListener("ihyaa:mount-toaster", onToastDemand);
      globalThis.clearTimeout(timer);
    };
  }, []);

  // Enable color transitions only after the first paint, so switching the
  // theme animates smoothly but the initial load doesn't flash.
  useEffect(() => {
    const id = requestAnimationFrame(() =>
      document.documentElement.classList.add("theme-ready"),
    );
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <SessionProvider refetchOnWindowFocus={false}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem nonce={nonce}>
        <LocaleProvider initialLocale={initialLocale} explicitLocale={explicitLocale}>
          <NetworkStatusListener />
          <PostHogSessionIdentification />
          {children}
          <SignedInRealtimeBridge />
          {ToasterComp ? <ToasterComp position="top-center" closeButton /> : null}
        </LocaleProvider>
      </ThemeProvider>
    </SessionProvider>
  );
}
