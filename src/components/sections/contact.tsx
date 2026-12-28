"use client";

import { Phone, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { capturePostHogEvent } from "@/lib/posthog-client";

import { submitContactMessage } from "@/app/actions/contacts";
import { OrnamentDivider } from "@/components/common/ornament-divider";
import { InViewReveal } from "@/components/common/in-view-reveal";
import { SocialIcon } from "@/components/common/social-icons";
import { Texture } from "@/components/common/texture";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLocale } from "@/i18n/locale-provider";
import { SOCIAL_LINKS } from "@/config/social";
import { EVENT } from "@/lib/content";
import { getNetworkErrorMessage } from "@/lib/network-status";
import { cn } from "@/lib/utils";

type Errors = { name?: string; email?: string; message?: string };

export function Contact({ embedded = false }: { embedded?: boolean }) {
  const { t, locale } = useLocale();
  const [values, setValues] = useState({ name: "", email: "", message: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<"idle" | "sending" | "success">("idle");

  function validate(): boolean {
    const next: Errors = {};
    if (!values.name.trim()) next.name = t("contact.errName");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email))
      next.email = t("contact.errEmail");
    if (!values.message.trim()) next.message = t("contact.errMessage");
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!validate()) return;
    setStatus("sending");
    const { notify } = await import("@/lib/toast");
    try {
      const res = await submitContactMessage(values);
      if (res.success) {
        void capturePostHogEvent("contact_message_submitted", { locale });
        setStatus("success");
        notify.success(t("contact.success"), { description: t("contact.successDesc") });
        setValues({ name: "", email: "", message: "" });
      } else {
        setStatus("idle");
        notify.error(res.error || "Failed to submit message");
      }
    } catch (err) {
      setStatus("idle");
      if (getNetworkErrorMessage(err)) return;
      notify.error(
        locale === "ar"
          ? "تعذر إرسال الرسالة. يرجى المحاولة لاحقاً."
          : "Failed to send message. Please try again later.",
      );
    }
  }

  const info = [
    { icon: Phone, label: t("contact.phoneLabel"), value: t("contact.phone"), href: EVENT.phoneHref, ltr: true },
  ];

  return (
    <section
      id="contact"
      className={cn(
        "relative overflow-x-clip",
        embedded ? "pt-10 pb-12 sm:pt-12 sm:pb-16" : "py-24 sm:py-32",
      )}
    >
      <div className="bg-spirit-gradient absolute inset-x-0 bottom-0 -z-10 h-72 opacity-[0.06] blur-3xl" />
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
          {/* Form */}
          <InViewReveal className="flex flex-col gap-5">
            <form noValidate onSubmit={handleSubmit} className="glass-strong flex flex-col gap-5 rounded-3xl border border-border/60 p-6 shadow-layered sm:p-8">
            {!embedded ? (
              <div className="flex flex-col gap-3">
                <span className="inline-flex w-max items-center gap-2 rounded-full glass px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-foreground">
                  <span className="size-1.5 rounded-full bg-brass" />
                  {t("contact.kicker")}
                </span>
                <h2 className="font-heading text-3xl font-semibold sm:text-4xl">
                  {t("contact.title")}
                </h2>
                <p className="text-muted-foreground">{t("contact.desc")}</p>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <h2 className="font-heading text-2xl font-bold sm:text-3xl">
                  {t("contact.formHeading")}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">{t("contact.desc")}</p>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <Label htmlFor="name">{t("contact.name")}</Label>
              <Input
                id="name"
                name="name"
                value={values.name}
                aria-invalid={!!errors.name}
                placeholder={t("contact.namePh")}
                onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
                className="h-11"
              />
              {errors.name ? (
                <span className="text-xs text-destructive">{errors.name}</span>
              ) : null}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="email">{t("contact.email")}</Label>
              <Input
                id="email"
                name="email"
                type="email"
                dir="ltr"
                value={values.email}
                aria-invalid={!!errors.email}
                placeholder={t("contact.emailPh")}
                onChange={(e) => setValues((v) => ({ ...v, email: e.target.value }))}
                className="h-11"
              />
              {errors.email ? (
                <span className="text-xs text-destructive">{errors.email}</span>
              ) : null}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="message">{t("contact.message")}</Label>
              <Textarea
                id="message"
                name="message"
                rows={5}
                value={values.message}
                aria-invalid={!!errors.message}
                placeholder={t("contact.messagePh")}
                onChange={(e) =>
                  setValues((v) => ({ ...v, message: e.target.value }))
                }
              />
              {errors.message ? (
                <span className="text-xs text-destructive">{errors.message}</span>
              ) : null}
            </div>

            <div className="pt-1">
              <Button
                type="submit"
                disabled={status === "sending"}
                className="bg-brass-gradient h-11 min-h-11 w-full shrink-0 whitespace-nowrap rounded-full px-8 text-sm font-semibold text-night shadow-layered transition-all hover:-translate-y-0.5 hover:opacity-95 sm:w-auto sm:text-base"
              >
                <Send className="size-4 shrink-0" />
                {status === "sending"
                  ? t("contact.sending")
                  : status === "success"
                    ? t("contact.success")
                    : t("contact.send")}
              </Button>
            </div>
            </form>
          </InViewReveal>

          {/* Info panel */}
          <InViewReveal
            className="glass-strong group relative flex flex-col gap-6 overflow-hidden rounded-3xl p-8 shadow-layered transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-1 hover:ring-1 hover:ring-brass/30 backdrop-blur-xl"
          >
            {/* Subtle moroccan texture on contact card */}
            <Texture pattern="girih" size={72} opacity={0.08} fade="radial" className="rounded-3xl pointer-events-none" />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-3xl bg-[radial-gradient(circle_at_center,color-mix(in_oklch,var(--gold)_22%,transparent),transparent_70%)] opacity-20 blur-2xl transition-opacity duration-500 group-hover:opacity-40"
            />
            <div>
              <h3 className="font-heading text-2xl font-semibold">
                {t("contact.infoTitle")}
              </h3>
              <OrnamentDivider compact className="mt-3 justify-start" />
            </div>

            <ul className="flex flex-col gap-5">
              {info.map((row) => (
                <li key={row.label} className="flex items-center gap-4">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-gold/25 to-emerald/20 text-brass ring-1 ring-brass/25">
                    <row.icon className="size-5" />
                  </span>
                  <div className="flex flex-col">
                    <span className="text-xs uppercase tracking-wide text-muted-foreground">
                      {row.label}
                    </span>
                    {row.href ? (
                      <a
                        href={row.href}
                        dir={row.ltr ? "ltr" : undefined}
                        className="font-medium transition-colors hover:text-green"
                      >
                        {row.value}
                      </a>
                    ) : (
                      <span className="font-medium">{row.value}</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            {/* Social media links */}
            <div className="flex flex-col gap-3 pt-2 border-t border-border/40">
              <span className="text-xs uppercase tracking-wide text-muted-foreground font-medium">
                {t("contact.socialTitle")}
              </span>
              <div className="flex flex-wrap items-center gap-3">
                {SOCIAL_LINKS.map((social) => {
                  return (
                    <a
                      key={social.platform}
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={t(social.ariaLabelKey)}
                      className="group/btn glass inline-flex min-h-11 items-center gap-2.5 rounded-2xl px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <SocialIcon platform={social.platform} className="size-5 shrink-0 transition-transform duration-300 group-hover/btn:scale-110" />
                      <span>{t(social.labelKey)}</span>
                    </a>
                  );
                })}
              </div>
            </div>
          </InViewReveal>
        </div>
      </div>
    </section>
  );
}
