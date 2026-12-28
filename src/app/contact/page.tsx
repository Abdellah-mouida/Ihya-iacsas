import type { Metadata } from "next";
import Link from "next/link";

import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { PageBackground } from "@/components/common/page-background";
import { PageHeader } from "@/components/common/page-header";
import { Contact } from "@/components/sections/contact";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { JsonLd } from "@/components/seo/json-ld";
import { Button } from "@/components/ui/button";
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
        <main className="relative z-10 pt-28 pb-12 sm:pt-36">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <Breadcrumbs items={[{ label: dict.breadcrumbs.contact }]} />
            <PageHeader
              kicker={dict.contactPage.kicker}
              title={dict.contactPage.title}
              lead={dict.contactPage.lead}
              actions={
                <>
                  <Button
                    asChild
                    size="lg"
                    className="bg-brass-gradient h-11 min-h-11 rounded-full px-6 font-semibold text-night shadow-sm hover:opacity-95"
                  >
                    <Link href={getLocalizedPath("/branches", urlLocale)} className="whitespace-nowrap">
                      {dict.contactPage.exploreBranches}
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    size="lg"
                    className="h-11 min-h-11 rounded-full px-6 font-semibold"
                  >
                    <Link href={getLocalizedPath("/events", urlLocale)} className="whitespace-nowrap">
                      {dict.contactPage.exploreEvents}
                    </Link>
                  </Button>
                </>
              }
            />
            <section className="mt-6 grid gap-4 sm:grid-cols-2">
              <article className="glass rounded-2xl border border-border/60 p-5">
                <h2 className="font-heading text-lg font-bold">{dict.contactPage.channelsTitle}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {dict.contactPage.channelsBody}
                </p>
              </article>
              <article className="glass rounded-2xl border border-border/60 p-5">
                <h2 className="font-heading text-lg font-bold">{dict.branchesPage.kicker}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {dict.contactPage.branchesNote}
                </p>
              </article>
            </section>
          </div>
          <Contact embedded />
        </main>
        <Footer />
      </PageBackground>
    </>
  );
}
