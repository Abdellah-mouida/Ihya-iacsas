import { NextResponse } from "next/server";

import {
  getBranchPublishedPhotoCounts,
  getPublicBranchesWithSlugs,
} from "@/lib/branches/public-data";
import { SOCIAL_LINKS } from "@/config/social";
import { EVENT } from "@/lib/content";
import { getActivityCatalog, getBranchGeoNames } from "@/lib/public-catalog";
import { getCachedPublicEventsSummary } from "@/lib/public-home-data";
import {
  BRAND_NAME_AR,
  BRAND_NAME_EN,
  BRAND_NAME_SHORT,
  getLocalizedPath,
  getSiteUrl,
} from "@/lib/seo";
import { listAlbums } from "@/lib/services/albums";

export const dynamic = "force-dynamic";

export async function GET() {
  const siteUrl = getSiteUrl();
  const [branches, events, albumsPage, branchPhotoCounts] = await Promise.all([
    getPublicBranchesWithSlugs().catch(() => []),
    getCachedPublicEventsSummary().catch(() => []),
    listAlbums({ actor: null, includeDrafts: false }).catch(() => ({ albums: [] })),
    getBranchPublishedPhotoCounts().catch(() => new Map<string, number>()),
  ]);

  const activities = getActivityCatalog();
  const phone = EVENT.phoneHref.replace(/^tel:/, "");
  const upcomingEvents = events.filter((ev) => !ev.ended);

  const lines: string[] = [
    `# ${BRAND_NAME_SHORT} (${BRAND_NAME_EN} / ${BRAND_NAME_AR})`,
    "",
    `> Official public reference for ${BRAND_NAME_EN} (${BRAND_NAME_AR}), a youth educational initiative in Morocco fostering Islamic values through educational gatherings, sports outings, cultural dialogues, and training workshops.`,
    "",
    `- Canonical Site: ${siteUrl}`,
    `- Arabic (Default, RTL): ${siteUrl}/`,
    `- English (LTR): ${siteUrl}/en`,
    `- Extended Markdown Reference: ${siteUrl}/llms-full.txt`,
    `- XML Sitemap: ${siteUrl}/sitemap.xml`,
    `- Contact Phone (Morocco): ${phone} (display: 0615789337)`,
    "",
    "## Core Public Pages",
    "",
    `- [Home (AR)](${siteUrl}/) / [Home (EN)](${siteUrl}/en): Official program overview, Quranic inspiration, activity pillars, Moroccan branches map, and public inquiries.`,
    `- [About Ihyaa (AR)](${siteUrl}/about) / [About (EN)](${siteUrl}/en/about): Mission, methodology, national presence, and the four activity tracks.`,
    `- [Activities Overview (AR)](${siteUrl}/activities) / [Activities (EN)](${siteUrl}/en/activities): Educational gatherings, outings, dialogues, and training workshops.`,
    `- [Events & Gatherings (AR)](${siteUrl}/events) / [Events (EN)](${siteUrl}/en/events): Published open and past youth events across Morocco.`,
    `- [Branches Directory (AR)](${siteUrl}/branches) / [Branches (EN)](${siteUrl}/en/branches): Active Moroccan city branches and regional coverage.`,
    `- [Photo Gallery (AR)](${siteUrl}/gallery) / [Gallery (EN)](${siteUrl}/en/gallery): Public photos and published albums from program activities.`,
    `- [Contact (AR)](${siteUrl}/contact) / [Contact (EN)](${siteUrl}/en/contact): Direct inquiry form, phone contact, and verified social channels.`,
    `- [Terms](${siteUrl}/terms) & [Privacy Policy](${siteUrl}/privacy): Platform usage and privacy terms.`,
    "",
    "## Four Program Activity Pillars",
    "",
    ...activities.map((act) => {
      const arUrl = `${siteUrl}${getLocalizedPath(`/activities/${act.slug}`, "ar")}`;
      const enUrl = `${siteUrl}${getLocalizedPath(`/activities/${act.slug}`, "en")}`;
      return `- [${act.titleEn} / ${act.titleAr}](${enUrl}) ([AR](${arUrl})): ${act.summaryEn} — ${act.leadEn}`;
    }),
    "",
    `## Active Moroccan Branches (${branches.length})`,
    "",
    ...(branches.length > 0
      ? branches.map((b) => {
          const geo = getBranchGeoNames(b);
          const enName = b.nameEn || b.nameAr;
          const photoCount = branchPhotoCounts.get(b.id) ?? 0;
          const galleryNote =
            photoCount > 0 ? ` — gallery: ${siteUrl}/branches/${b.slug}/gallery (${photoCount} photos)` : "";
          return `- [${enName} (${b.nameAr})](${siteUrl}/branches/${b.slug}) — ${geo.regionEn} (${geo.regionAr})${galleryNote}`;
        })
      : ["- No active branches are currently published."]),
    "",
    `## Published Public Events (${upcomingEvents.length} upcoming / ${events.length} total)`,
    "",
    ...(events.length > 0
      ? events.slice(0, 20).map((ev) => {
          const slugOrId = ev.slug || ev.id;
          const title = ev.titleEn || ev.titleAr;
          return `- [${title}](${siteUrl}/events/${slugOrId}) — ${ev.location} (${new Date(ev.date).toISOString().slice(0, 10)})`;
        })
      : [
          `- Currently 0 published events are scheduled in the public catalog. See ${siteUrl}/events for live updates.`,
        ]),
    "",
    `## Published Photo Albums (${albumsPage.albums.length})`,
    "",
    ...(albumsPage.albums.length > 0
      ? albumsPage.albums.slice(0, 20).map((album) => {
          const title = album.nameEn || album.nameAr;
          return `- [${title}](${siteUrl}/gallery/albums/${album.slug}) (${album.photoCount} photos)`;
        })
      : [`- Currently 0 published photo albums are listed. See ${siteUrl}/gallery.`]),
    "",
    "## Official Social Channels",
    "",
    ...SOCIAL_LINKS.map((s) => `- ${s.platform}: ${s.href}`),
    "",
    "## Non-Indexable / Private Areas",
    "",
    "- Internal search (`/search`, `/en/search`), authentication (`/login`, `/signup`), member chat (`/chat`, `/messages`), admin (`/admin/*`), booking workflows (`/book`, `/events/*/book`), and `/api/*` are excluded from search indexing.",
    "",
  ];

  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
