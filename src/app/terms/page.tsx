import type { Metadata } from "next";

import { auth } from "@/auth";
import { JsonLd } from "@/components/seo/json-ld";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { TermsView } from "@/components/pages/terms-view";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  getLocalizedPath,
  getRequestLocaleState,
  getSeoCopy,
  getSiteUrl,
} from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, urlLocale } = await getRequestLocaleState();
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    urlLocale,
    path: "/terms",
    title: copy.termsTitle,
    description: copy.termsDesc,
  });
}

export default async function TermsPage() {
  const [session, { locale, urlLocale }] = await Promise.all([
    auth(),
    getRequestLocaleState(),
  ]);
  const siteUrl = getSiteUrl();
  const copy = getSeoCopy(locale);
  const localizedPath = getLocalizedPath("/terms", urlLocale);
  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd(
            siteUrl,
            [
              { name: locale === "ar" ? "الرئيسية" : "Home", path: "/" },
              { name: copy.termsTitle, path: "/terms" },
            ],
            urlLocale,
          ),
          buildWebPageJsonLd({
            siteUrl,
            path: localizedPath,
            locale,
            title: copy.termsTitle,
            description: copy.termsDesc,
          }),
        ]}
      />
      <GlassNavbar initialSession={session} />
      <main className="min-h-screen">
        <div className="relative">
          <TermsView />
        </div>
      </main>
      <Footer />
    </>
  );
}
