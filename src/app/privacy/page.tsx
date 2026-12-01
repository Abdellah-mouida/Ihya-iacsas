import type { Metadata } from "next";

import { auth } from "@/auth";
import { JsonLd } from "@/components/seo/json-ld";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { PrivacyView } from "@/components/pages/privacy-view";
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
    path: "/privacy",
    title: copy.privacyTitle,
    description: copy.privacyDesc,
  });
}

export default async function PrivacyPage() {
  const [session, locale] = await Promise.all([auth(), getRequestLocale()]);
  const siteUrl = getSiteUrl();
  const copy = getSeoCopy(locale);
  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd(siteUrl, [
            { name: locale === "ar" ? "الرئيسية" : "Home", path: "/" },
            { name: copy.privacyTitle, path: "/privacy" },
          ]),
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: copy.privacyTitle,
            description: copy.privacyDesc,
            url: `${siteUrl}/privacy`,
            inLanguage: locale === "ar" ? "ar-MA" : "en-US",
          },
        ]}
      />
      <GlassNavbar initialSession={session} />
      <main className="min-h-screen">
        <div className="relative">
          <PrivacyView />
        </div>
      </main>
      <Footer />
    </>
  );
}
