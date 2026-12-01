import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { auth } from "@/auth";
import { JsonLd } from "@/components/seo/json-ld";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { AlbumDetailContent } from "@/components/sections/album-detail-content";
import { can } from "@/lib/permissions";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  getRequestLocale,
  getSeoCopy,
  getSiteUrl,
} from "@/lib/seo";
import { getAlbumBySlug } from "@/lib/services/albums";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const [{ slug }, locale] = await Promise.all([params, getRequestLocale()]);
  const session = await auth().catch(() => null);
  const actor =
    session?.user?.id && !session.user.mustChangePassword
      ? { id: session.user.id, role: session.user.role }
      : null;
  const canManageAlbums = Boolean(actor && can(actor.role, "albums:manage"));
  const res = await getAlbumBySlug({
    slug,
    actor,
    includeDrafts: canManageAlbums,
    limit: 1,
  }).catch(() => null);

  const copy = getSeoCopy(locale);
  if (!res) {
    notFound();
  }

  const albumTitle =
    locale === "ar"
      ? res.album.nameAr
      : res.album.nameEn || res.album.nameAr;
  const rawDesc =
    locale === "ar"
      ? res.album.descriptionAr || res.album.descriptionEn
      : res.album.descriptionEn || res.album.descriptionAr;
  const description =
    rawDesc && rawDesc.trim().length >= 120 && rawDesc.trim().length <= 160
      ? rawDesc.trim()
      : copy.albumDesc.replace("{name}", albumTitle).slice(0, 160);

  return buildPageMetadata({
    locale,
    path: `/gallery/albums/${encodeURIComponent(res.album.slug)}`,
    title: albumTitle,
    description,
    ogImage: `/gallery/albums/${encodeURIComponent(res.album.slug)}/opengraph-image`,
    robots: res.album.published
      ? { index: true, follow: true }
      : { index: false, follow: false },
  });
}

export default async function AlbumDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [{ slug }, locale] = await Promise.all([params, getRequestLocale()]);
  const session = await auth().catch(() => null);
  const actor =
    session?.user?.id && !session.user.mustChangePassword
      ? { id: session.user.id, role: session.user.role }
      : null;
  const res = await getAlbumBySlug({
    slug,
    actor,
    includeDrafts: Boolean(actor && can(actor.role, "albums:manage")),
    limit: 60,
  });

  if (!res) {
    notFound();
  }

  const siteUrl = getSiteUrl();
  const copy = getSeoCopy(locale);
  const albumTitle =
    locale === "ar"
      ? res.album.nameAr
      : res.album.nameEn || res.album.nameAr;
  const albumUrl = `${siteUrl}/gallery/albums/${encodeURIComponent(res.album.slug)}`;

  return (
    <div className="relative isolate flex min-h-dvh flex-col text-foreground overflow-x-clip">
      <JsonLd
        data={[
          buildBreadcrumbJsonLd(siteUrl, [
            { name: locale === "ar" ? "الرئيسية" : "Home", path: "/" },
            { name: copy.galleryTitle, path: "/gallery" },
            {
              name: albumTitle,
              path: `/gallery/albums/${encodeURIComponent(res.album.slug)}`,
            },
          ]),
          {
            "@context": "https://schema.org",
            "@type": "ImageGallery",
            name: albumTitle,
            description:
              (locale === "ar"
                ? res.album.descriptionAr || res.album.descriptionEn
                : res.album.descriptionEn || res.album.descriptionAr) ||
              copy.albumDesc.replace("{name}", albumTitle),
            url: albumUrl,
            numberOfItems: res.album.photoCount,
            image: res.photos.slice(0, 12).map((p) => ({
              "@type": "ImageObject",
              contentUrl: p.imageUrl.startsWith("http")
                ? p.imageUrl
                : `${siteUrl}${p.imageUrl}`,
              caption:
                (locale === "ar"
                  ? p.captionAr || p.captionEn
                  : p.captionEn || p.captionAr) || albumTitle,
            })),
          },
        ]}
      />
      <GlassNavbar />
      <main id="main-content" className="relative z-10 flex flex-1 flex-col pt-16">
        <AlbumDetailContent
          album={{
            id: res.album.id,
            slug: res.album.slug,
            nameAr: res.album.nameAr,
            nameEn: res.album.nameEn,
            descriptionAr: res.album.descriptionAr,
            descriptionEn: res.album.descriptionEn,
            published: res.album.published,
            photoCount: res.album.photoCount,
          }}
          initialPhotos={res.photos}
          initialCursor={res.nextCursor}
          initialHasMore={res.hasMore}
        />
      </main>
      <Footer />
    </div>
  );
}
