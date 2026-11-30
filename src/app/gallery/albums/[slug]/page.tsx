import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { auth } from "@/auth";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { AlbumDetailContent } from "@/components/sections/album-detail-content";
import { can } from "@/lib/permissions";
import { getAlbumBySlug } from "@/lib/services/albums";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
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

  if (!res) {
    return { title: "المعرض | إحياء — Ihyaa Gallery" };
  }
  const title = res.album.nameEn
    ? `${res.album.nameAr} — ${res.album.nameEn}`
    : res.album.nameAr;
  return {
    title: `${title} | إحياء — Ihyaa Gallery`,
    description: res.album.descriptionAr || res.album.descriptionEn || undefined,
  };
}

export default async function AlbumDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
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

  return (
    <div className="relative isolate flex min-h-dvh flex-col text-foreground overflow-x-clip">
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
