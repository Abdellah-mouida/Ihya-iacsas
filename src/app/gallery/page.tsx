import type { Metadata } from "next";

import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/common/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { GalleryPageContent } from "@/components/sections/gallery-page-content";
import { can } from "@/lib/permissions";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  getLocalizedPath,
  getRequestLocaleState,
  getSeoCopy,
  getSiteUrl,
} from "@/lib/seo";
import {
  listAlbums,
  listPublicGalleryPhotosByCursor,
} from "@/lib/services/albums";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, urlLocale } = await getRequestLocaleState();
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    urlLocale,
    path: "/gallery",
    title: copy.galleryTitle,
    description: copy.galleryDesc,
  });
}

export default async function GalleryPage({
  searchParams,
}: {
  searchParams?: Promise<{ view?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const initialView = params.view === "albums" ? "albums" : "photos";

  const [session, localeState] = await Promise.all([
    auth().catch(() => null),
    getRequestLocaleState(),
  ]);
  const { locale, urlLocale } = localeState;
  const actor =
    session?.user?.id && !session.user.mustChangePassword
      ? { id: session.user.id, role: session.user.role }
      : null;
  const canManageAlbums = Boolean(actor && can(actor.role, "albums:manage"));

  const [photoPage, albumsPage] = await Promise.all([
    listPublicGalleryPhotosByCursor({ limit: 60 }),
    listAlbums({ actor, includeDrafts: canManageAlbums }),
  ]);

  const siteUrl = getSiteUrl();
  const copy = getSeoCopy(locale);
  const localizedGalleryPath = getLocalizedPath("/gallery", urlLocale);
  const imageGalleryJsonLd = {
    "@context": "https://schema.org",
    "@type": "ImageGallery",
    name: copy.galleryTitle,
    description: copy.galleryDesc,
    url: `${siteUrl}${localizedGalleryPath}`,
    inLanguage: locale === "ar" ? "ar-MA" : "en-US",
    numberOfItems: photoPage.total,
    image: photoPage.photos.slice(0, 12).map((p) => ({
      "@type": "ImageObject",
      contentUrl: p.imageUrl.startsWith("http") ? p.imageUrl : `${siteUrl}${p.imageUrl}`,
      caption:
        (locale === "ar" ? p.captionAr || p.captionEn : p.captionEn || p.captionAr) ||
        copy.galleryTitle,
    })),
  };

  return (
    <div className="relative isolate flex min-h-dvh flex-col text-foreground overflow-x-clip">
      <JsonLd
        data={[
          buildWebPageJsonLd({
            siteUrl,
            path: localizedGalleryPath,
            locale,
            title: copy.galleryTitle,
            description: copy.galleryDesc,
            type: "CollectionPage",
          }),
          buildBreadcrumbJsonLd(
            siteUrl,
            [
              { name: locale === "ar" ? "الرئيسية" : "Home", path: "/" },
              { name: copy.galleryTitle, path: "/gallery" },
            ],
            urlLocale,
          ),
          imageGalleryJsonLd,
        ]}
      />
      <GlassNavbar />
      <main id="main-content" className="relative z-10 flex flex-1 flex-col pt-24 sm:pt-28">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <Breadcrumbs
            items={[{ label: locale === "ar" ? "معرض الصور" : "Gallery" }]}
            className="mb-2"
          />
        </div>
        <GalleryPageContent
          initialPhotos={photoPage.photos}
          initialCursor={photoPage.nextCursor}
          initialHasMore={photoPage.hasMore}
          totalPhotos={photoPage.total}
          initialAlbums={albumsPage.albums}
          initialView={initialView}
        />
      </main>
      <Footer />
    </div>
  );
}
