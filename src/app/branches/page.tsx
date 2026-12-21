import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, MapPin } from "lucide-react";

import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { PageBackground } from "@/components/common/page-background";
import { Branches } from "@/components/sections/branches";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { JsonLd } from "@/components/seo/json-ld";
import { getPublicBranchesWithSlugs } from "@/lib/branches/public-data";
import { getBranchGeoNames } from "@/lib/public-catalog";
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
  const ArrowIcon = locale === "ar" ? ArrowLeft : ArrowRight;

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
            <header className="mb-8 max-w-3xl">
              <span className="inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-foreground">
                <span className="size-1.5 rounded-full bg-brass" />
                {dict.branchesPage.kicker}
              </span>
              <h1 className="mt-4 font-heading text-3xl font-extrabold text-balance sm:text-4xl lg:text-5xl">
                {dict.branchesPage.title}
              </h1>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground sm:text-lg">
                {dict.branchesPage.lead}
              </p>
            </header>

            {branches.length > 0 ? (
              <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {branches.map((branch) => {
                  const geo = getBranchGeoNames(branch);
                  const branchName =
                    locale === "ar" ? branch.nameAr : branch.nameEn || branch.nameAr;
                  const regionName = locale === "ar" ? geo.regionAr : geo.regionEn;
                  return (
                    <Link
                      key={branch.id}
                      href={getLocalizedPath(`/branches/${branch.slug}`, urlLocale)}
                      className="glass group flex items-center justify-between rounded-2xl border border-border/60 p-5 shadow-layered transition-all hover:-translate-y-0.5 hover:border-brass/50"
                    >
                      <div className="flex items-start gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--main)]/12 text-[var(--main)]">
                          <MapPin className="size-5" aria-hidden />
                        </span>
                        <div>
                          <h2 className="font-heading text-lg font-bold group-hover:text-[var(--main)]">
                            {branchName}
                          </h2>
                          <p className="text-xs text-muted-foreground">{regionName}</p>
                        </div>
                      </div>
                      <ArrowIcon className="size-4 shrink-0 text-muted-foreground group-hover:text-[var(--main)]" aria-hidden />
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>

          <Branches branches={branches} />
        </main>
        <Footer />
      </PageBackground>
    </>
  );
}
