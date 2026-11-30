import type { Metadata } from "next";

import { auth } from "@/auth";
import { JsonLd } from "@/components/seo/json-ld";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { GalleryPageContent } from "@/components/sections/gallery-page-content";
import { can } from "@/lib/permissions";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  getRequestLocale,
  getSeoCopy,
  getSiteUrl,
} from "@/lib/seo";
import {
  listAlbums,
  listPublicGalleryPhotosByCursor,
} from "@/lib/services/albums";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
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

  const [session, locale] = await Promise.all([
    auth().catch(() => null),
    getRequestLocale(),
  ]);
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
  const imageGalleryJsonLd = {
    "@context": "https://schema.org",
    "@type": "ImageGallery",
    name: copy.galleryTitle,
    description: copy.galleryDesc,
    url: `${siteUrl}/gallery`,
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
          buildBreadcrumbJsonLd(siteUrl, [
            { name: locale === "ar" ? "الرئيسية" : "Home", path: "/" },
            { name: copy.galleryTitle, path: "/gallery" },
          ]),
          imageGalleryJsonLd,
        ]}
      />
      <GlassNavbar />
      <main id="main-content" className="relative z-10 flex flex-1 flex-col pt-16">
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
