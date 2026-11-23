import dynamic from "next/dynamic";
import { Suspense } from "react";

import { PageBackground } from "@/components/common/page-background";
import { About } from "@/components/sections/about";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { Hero } from "@/components/sections/hero";
import { getPublicBranches } from "@/lib/branches/public-data";
import {
  getCachedActiveCarouselPosts,
  getCachedHomeGalleryPhotos,
  getCachedPublicEventFlags,
} from "@/lib/public-home-data";
import deferred from "@/components/sections/home-deferred.module.css";

const Branches = dynamic(() =>
  import("@/components/sections/branches").then((m) => m.Branches),
);
const CardCarousel = dynamic(() =>
  import("@/components/sections/card-carousel").then((m) => m.CardCarousel),
);
const Gallery = dynamic(() =>
  import("@/components/sections/gallery").then((m) => m.Gallery),
);
const Program = dynamic(() =>
  import("@/components/sections/program").then((m) => m.Program),
);
const Contact = dynamic(() =>
  import("@/components/sections/contact").then((m) => m.Contact),
);
const Footer = dynamic(() =>
  import("@/components/sections/footer").then((m) => m.Footer),
);

export const revalidate = 300;

export default async function Home() {
  const [branches, carouselPosts, eventFlags, galleryPhotos] = await Promise.all([
    getPublicBranches(),
    getCachedActiveCarouselPosts(),
    getCachedPublicEventFlags(),
    getCachedHomeGalleryPhotos(10),
  ]);
  return (
    <PageBackground variant="default">
      <GlassNavbar
        initialBookable={eventFlags.hasBookable}
        initialHasNewEvent={eventFlags.hasNew}
      />
      <main>
        <Hero />
        {/* Content sections with subtle ambient depth */}
        <div className="relative">
          <Suspense fallback={null}>
            <About branchCount={branches.length} />
          </Suspense>
          <Suspense fallback={null}>
            <div className={deferred.branches}><Branches branches={branches} /></div>
          </Suspense>
          <Suspense fallback={null}>
            <div className={deferred.carousel}><CardCarousel initialPosts={carouselPosts} /></div>
          </Suspense>
          <Suspense fallback={null}>
            <div className={deferred.gallery}><Gallery initialPhotos={galleryPhotos} /></div>
          </Suspense>
          <Suspense fallback={null}>
            <div className={deferred.program}><Program /></div>
          </Suspense>
          <Suspense fallback={null}>
            <div className={deferred.contact}><Contact /></div>
          </Suspense>
        </div>
      </main>
      <Suspense fallback={null}>
        <div className={deferred.footer}><Footer /></div>
      </Suspense>
    </PageBackground>
  );
}
