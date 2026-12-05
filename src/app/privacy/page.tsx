import type { Metadata } from "next";

import { auth } from "@/auth";
import { JsonLd } from "@/components/seo/json-ld";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { PrivacyView } from "@/components/pages/privacy-view";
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
    path: "/privacy",
    title: copy.privacyTitle,
    description: copy.privacyDesc,
  });
}

export default async function PrivacyPage() {
  const [session, { locale, urlLocale }] = await Promise.all([
    auth(),
    getRequestLocaleState(),
  ]);
  const siteUrl = getSiteUrl();
  const copy = getSeoCopy(locale);
  const localizedPath = getLocalizedPath("/privacy", urlLocale);
  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd(
            siteUrl,
            [
              { name: locale === "ar" ? "الرئيسية" : "Home", path: "/" },
              { name: copy.privacyTitle, path: "/privacy" },
            ],
            urlLocale,
          ),
          buildWebPageJsonLd({
            siteUrl,
            path: localizedPath,
            locale,
            title: copy.privacyTitle,
            description: copy.privacyDesc,
          }),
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
