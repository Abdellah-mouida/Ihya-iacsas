import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Images, MapPin } from "lucide-react";

import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { PageBackground } from "@/components/common/page-background";
import { BranchFullGalleryClient } from "@/components/sections/branch-gallery";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { JsonLd } from "@/components/seo/json-ld";
import { getPublicBranchBySlug, getPublicBranchGalleryPhotos } from "@/lib/branches/public-data";
import { getBranchGeoNames } from "@/lib/public-catalog";
import {
  buildBranchPlaceJsonLd,
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  getLocalizedPath,
  getRequestLocaleState,
  getSiteUrl,
} from "@/lib/seo";
import { listPublicGalleryPhotosByCursor } from "@/lib/services/albums";
import ar from "../../../../../locales/ar.json";
import en from "../../../../../locales/en.json";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const [{ slug }, { locale, urlLocale }] = await Promise.all([
    params,
    getRequestLocaleState(),
  ]);
  const branch = await getPublicBranchBySlug(slug).catch(() => null);
  if (!branch) {
    return buildPageMetadata({
      locale,
      urlLocale,
      path: `/branches/${slug}/gallery`,
      title: locale === "ar" ? "الفرع غير موجود" : "Branch Not Found",
      description:
        locale === "ar"
          ? "الفرع المطلوب غير متاح."
          : "The requested branch could not be found.",
      robots: { index: false, follow: false },
    });
  }

  const dict = locale === "en" ? en : ar;
  const geo = getBranchGeoNames(branch);
  const name = locale === "ar" ? branch.nameAr : branch.nameEn || branch.nameAr;
  const region = locale === "ar" ? geo.regionAr : geo.regionEn;
  const galleryRes = await getPublicBranchGalleryPhotos(branch.id, {
    limit: 1,
  }).catch(() => ({ photos: [], total: 0 }));

  const title = dict.seo.branchGalleryTitle.replace("{name}", name);
  const description = dict.seo.branchGalleryDesc
    .replace("{name}", name)
    .replace("{region}", region)
    .slice(0, 160);
  const hasPhotos = galleryRes.total > 0;

  return buildPageMetadata({
    locale,
    urlLocale,
    path: `/branches/${branch.slug}/gallery`,
    title,
    description,
    ogImage: galleryRes.photos[0]?.imageUrl || "/opengraph-image",
    robots: hasPhotos
      ? { index: true, follow: true }
      : { index: false, follow: true },
  });
}

export default async function BranchGalleryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [{ slug }, session, { locale, urlLocale }] = await Promise.all([
    params,
    auth(),
    getRequestLocaleState(),
  ]);

  const branch = await getPublicBranchBySlug(slug).catch(() => null);
  if (!branch) {
    notFound();
  }

  const galleryRes = await getPublicBranchGalleryPhotos(branch.id, {
    limit: 60,
  });
  let nextCursor: string | null = null;
  if (galleryRes.total > galleryRes.photos.length) {
    const paged = await listPublicGalleryPhotosByCursor({
      branchId: branch.id,
      limit: 60,
    });
    nextCursor = paged.nextCursor;
  }

  const dict = locale === "en" ? en : ar;
  const geo = getBranchGeoNames(branch);
  const name = locale === "ar" ? branch.nameAr : branch.nameEn || branch.nameAr;
  const regionName = locale === "ar" ? geo.regionAr : geo.regionEn;
  const siteUrl = getSiteUrl();
  const branchBasePath = `/branches/${branch.slug}`;
  const galleryBasePath = `${branchBasePath}/gallery`;
  const localizedPath = getLocalizedPath(galleryBasePath, urlLocale);
  const title = dict.seo.branchGalleryTitle.replace("{name}", name);
  const description = dict.seo.branchGalleryDesc
    .replace("{name}", name)
    .replace("{region}", regionName);
  const BackIcon = locale === "ar" ? ArrowRight : ArrowLeft;
  const countLabel = dict.gallery.photosCount.replace(
    "{count}",
    new Intl.NumberFormat(locale === "ar" ? "ar-MA" : "en-US").format(galleryRes.total),
  );

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd(
            siteUrl,
            [
              { name: dict.breadcrumbs.home, path: "/" },
              { name: dict.breadcrumbs.branches, path: "/branches" },
              { name, path: branchBasePath },
              { name: dict.breadcrumbs.gallery, path: galleryBasePath },
            ],
            urlLocale,
          ),
          buildWebPageJsonLd({
            siteUrl,
            path: localizedPath,
            locale,
            title,
            description,
            type: "CollectionPage",
          }),
          buildBranchPlaceJsonLd({
            siteUrl,
            locale,
            urlLocale,
            branch,
            regionName,
          }),
          {
            "@context": "https://schema.org",
            "@type": "ImageGallery",
            name: title,
            description,
            inLanguage: locale === "ar" ? "ar-MA" : "en-US",
            url: `${siteUrl}${localizedPath}`,
            numberOfItems: galleryRes.total,
            image: galleryRes.photos.slice(0, 12).map((p) => ({
              "@type": "ImageObject",
              contentUrl: p.imageUrl.startsWith("http")
                ? p.imageUrl
                : `${siteUrl}${p.imageUrl}`,
              caption:
                (locale === "ar"
                  ? p.captionAr || p.captionEn || p.titleAr
                  : p.captionEn || p.captionAr || p.titleEn) || title,
            })),
          },
        ]}
      />
      <GlassNavbar initialSession={session} />
      <PageBackground variant="content">
        <main className="relative z-10 mx-auto max-w-6xl px-4 pt-28 pb-20 sm:px-6 sm:pt-36">
          <Breadcrumbs
            items={[
              { label: dict.breadcrumbs.branches, href: "/branches" },
              { label: name, href: branchBasePath },
              { label: dict.breadcrumbs.gallery },
            ]}
          />

          <div className="mb-6">
            <Link
              href={getLocalizedPath(branchBasePath, urlLocale)}
              className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <BackIcon className="size-4" aria-hidden />
              <span>{dict.branchesPage.backToBranch}</span>
            </Link>
          </div>

          <section className="glass-strong rounded-3xl border border-border/60 p-6 shadow-layered sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full glass px-3 py-1 text-xs font-semibold text-foreground">
                <MapPin className="size-3.5 text-brass" aria-hidden />
                <span>{regionName}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-card/65 px-3 py-1 text-xs font-semibold text-muted-foreground tabular-nums">
                <Images className="size-3.5 text-[var(--main)]" aria-hidden />
                <span>{countLabel}</span>
              </span>
            </div>

            <h1 className="mt-4 font-display text-3xl font-bold leading-snug sm:text-4xl">
              {title}
            </h1>
            <p className="mt-3 max-w-3xl text-base leading-relaxed text-muted-foreground">
              {description}
            </p>
          </section>

          <BranchFullGalleryClient
            branchId={branch.id}
            branchName={name}
            initialPhotos={galleryRes.photos}
            initialCursor={nextCursor}
            initialHasMore={galleryRes.total > galleryRes.photos.length}
            totalCount={galleryRes.total}
          />
        </main>
        <Footer />
      </PageBackground>
    </>
  );
}
