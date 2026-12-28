import type { Metadata } from "next";
import Link from "next/link";
import { MapPin } from "lucide-react";

import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { PageBackground } from "@/components/common/page-background";
import { PageHeader } from "@/components/common/page-header";
import { Branches } from "@/components/sections/branches";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { JsonLd } from "@/components/seo/json-ld";
import { Button } from "@/components/ui/button";
import { getPublicBranchesWithSlugs } from "@/lib/branches/public-data";
import { MOROCCAN_REGIONS } from "@/data/morocco";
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

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, urlLocale } = await getRequestLocaleState();
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    urlLocale,
    path: "/branches",
    title: copy.branchesTitle,
    description: copy.branchesDesc,
  });
}

export default async function BranchesPage() {
  const [session, { locale, urlLocale }, branches] = await Promise.all([
    auth(),
    getRequestLocaleState(),
    getPublicBranchesWithSlugs().catch(() => []),
  ]);
  const dict = locale === "en" ? en : ar;
  const copy = getSeoCopy(locale);
  const siteUrl = getSiteUrl();
  const localizedPath = getLocalizedPath("/branches", urlLocale);

  const activeRegionIds = Array.from(new Set(branches.map((b) => b.regionId)));
  const activeRegionNames = activeRegionIds
    .map((regionId) => {
      const region = MOROCCAN_REGIONS.find((item) => item.id === regionId);
      return region ? region.name[locale === "ar" ? "ar" : "en"] : null;
    })
    .filter((name): name is string => Boolean(name));

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd(
            siteUrl,
            [
              { name: dict.breadcrumbs.home, path: "/" },
              { name: dict.breadcrumbs.branches, path: "/branches" },
            ],
            urlLocale,
          ),
          buildWebPageJsonLd({
            siteUrl,
            path: localizedPath,
            locale,
            title: copy.branchesTitle,
            description: copy.branchesDesc,
            type: "CollectionPage",
          }),
        ]}
      />
      <GlassNavbar initialSession={session} />
      <PageBackground variant="content">
        <main className="relative z-10 pt-28 pb-16 sm:pt-36">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <Breadcrumbs items={[{ label: dict.breadcrumbs.branches }]} />

            <PageHeader
              kicker={dict.branchesPage.kicker}
              title={dict.branchesPage.title}
              lead={dict.branchesPage.lead}
              meta={
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-card/65 px-3 py-1 text-xs font-semibold text-muted-foreground tabular-nums">
                  <MapPin className="size-3.5 text-brass" aria-hidden />
                  <span>
                    {dict.aboutPage.branchesSummary.replace(
                      "{count}",
                      new Intl.NumberFormat(locale).format(branches.length),
                    )}
                  </span>
                </span>
              }
              actions={
                <>
                  <Button
                    asChild
                    size="lg"
                    className="bg-brass-gradient h-11 min-h-11 rounded-full px-6 font-semibold text-night shadow-sm hover:opacity-95"
                  >
                    <Link href={getLocalizedPath("/events", urlLocale)} className="whitespace-nowrap">
                      {dict.branchesPage.exploreEvents}
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    size="lg"
                    className="h-11 min-h-11 rounded-full px-6 font-semibold"
                  >
                    <Link href={getLocalizedPath("/contact", urlLocale)} className="whitespace-nowrap">
                      {dict.branchesPage.contactBranch}
                    </Link>
                  </Button>
                </>
              }
            />

            {activeRegionNames.length > 0 ? (
              <div className="mt-6 flex flex-wrap items-center gap-2" aria-label={dict.branchesPage.regionLabel}>
                {activeRegionNames.map((regionName) => (
                  <span
                    key={regionName}
                    className="rounded-full border border-border/60 bg-card/55 px-3 py-1 text-xs font-medium text-muted-foreground"
                  >
                    {regionName}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <Branches branches={branches} embedded />
        </main>
        <Footer />
      </PageBackground>
    </>
  );
}
