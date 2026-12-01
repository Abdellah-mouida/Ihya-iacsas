import type { Metadata } from "next";

import { auth } from "@/auth";
import { JsonLd } from "@/components/seo/json-ld";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { TermsView } from "@/components/pages/terms-view";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  getRequestLocale,
  getSeoCopy,
  getSiteUrl,
} from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    path: "/terms",
    title: copy.termsTitle,
    description: copy.termsDesc,
  });
}

export default async function TermsPage() {
  const [session, locale] = await Promise.all([auth(), getRequestLocale()]);
  const siteUrl = getSiteUrl();
  const copy = getSeoCopy(locale);
  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd(siteUrl, [
            { name: locale === "ar" ? "الرئيسية" : "Home", path: "/" },
            { name: copy.termsTitle, path: "/terms" },
          ]),
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: copy.termsTitle,
            description: copy.termsDesc,
            url: `${siteUrl}/terms`,
            inLanguage: locale === "ar" ? "ar-MA" : "en-US",
          },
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
