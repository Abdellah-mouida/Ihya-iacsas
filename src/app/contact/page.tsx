import type { Metadata } from "next";
import Link from "next/link";

import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { PageBackground } from "@/components/common/page-background";
import { Contact } from "@/components/sections/contact";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { JsonLd } from "@/components/seo/json-ld";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  getLocalizedPath,
  getRequestLocaleState,
  getSeoCopy,
  getSiteUrl,
} from "@/lib/seo";
import ar from "../../../locales/ar.json";
import en from "../../../locales/en.json";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, urlLocale } = await getRequestLocaleState();
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    urlLocale,
    path: "/contact",
    title: copy.contactTitle,
    description: copy.contactDesc,
  });
}

export default async function ContactPage() {
  const [session, { locale, urlLocale }] = await Promise.all([
    auth(),
    getRequestLocaleState(),
  ]);
  const dict = locale === "en" ? en : ar;
  const copy = getSeoCopy(locale);
  const siteUrl = getSiteUrl();
  const localizedPath = getLocalizedPath("/contact", urlLocale);

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd(
            siteUrl,
            [
              { name: dict.breadcrumbs.home, path: "/" },
              { name: dict.breadcrumbs.contact, path: "/contact" },
            ],
            urlLocale,
          ),
          buildWebPageJsonLd({
            siteUrl,
            path: localizedPath,
            locale,
            title: copy.contactTitle,
            description: copy.contactDesc,
            type: "ContactPage",
          }),
        ]}
      />
      <GlassNavbar initialSession={session} />
      <PageBackground variant="content">
        <main className="relative z-10 pt-28 pb-10 sm:pt-36">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <Breadcrumbs items={[{ label: dict.breadcrumbs.contact }]} />
            <header className="mb-4 max-w-3xl">
              <span className="inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-foreground">
                <span className="size-1.5 rounded-full bg-brass" />
                {dict.contactPage.kicker}
              </span>
              <h1 className="mt-4 font-heading text-3xl font-extrabold text-balance sm:text-4xl lg:text-5xl">
                {dict.contactPage.title}
              </h1>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground sm:text-lg">
                {dict.contactPage.lead}
              </p>
              <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold">
                <Link
                  href={getLocalizedPath("/branches", urlLocale)}
                  className="text-[var(--main)] underline-offset-4 hover:underline"
                >
                  {dict.contactPage.exploreBranches}
                </Link>
                <Link
                  href={getLocalizedPath("/events", urlLocale)}
                  className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  {dict.contactPage.exploreEvents}
                </Link>
              </div>
            </header>
          </div>
          <Contact />
        </main>
        <Footer />
      </PageBackground>
    </>
  );
}
