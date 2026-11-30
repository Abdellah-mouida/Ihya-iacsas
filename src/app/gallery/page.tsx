import type { Metadata } from "next";

import { auth } from "@/auth";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { GalleryPageContent } from "@/components/sections/gallery-page-content";
import { can } from "@/lib/permissions";
import {
  listAlbums,
  listPublicGalleryPhotosByCursor,
} from "@/lib/services/albums";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "المعرض | إحياء — Ihyaa Gallery",
  description: "لحظات إحياء في مدن المغرب: لقاءات، ورشات، ورحلات شبابية.",
};

export default async function GalleryPage({
  searchParams,
}: {
  searchParams?: Promise<{ view?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const initialView = params.view === "albums" ? "albums" : "photos";

  const session = await auth().catch(() => null);
  const actor =
    session?.user?.id && !session.user.mustChangePassword
      ? { id: session.user.id, role: session.user.role }
      : null;
  const canManageAlbums = Boolean(actor && can(actor.role, "albums:manage"));

  const [photoPage, albumsPage] = await Promise.all([
    listPublicGalleryPhotosByCursor({ limit: 60 }),
    listAlbums({ actor, includeDrafts: canManageAlbums }),
  ]);

  return (
    <div className="relative isolate flex min-h-dvh flex-col text-foreground overflow-x-clip">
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
