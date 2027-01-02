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
  BRAND_ALTERNATE_NAMES,
  BRAND_NAME_AR,
  BRAND_NAME_EN,
  BRAND_NAME_SHORT,
  getLocalizedPath,
  getSiteUrl,
} from "@/lib/seo";
import { listAlbums } from "@/lib/services/albums";
import ar from "../../../locales/ar.json";
import en from "../../../locales/en.json";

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

  const lines: string[] = [
    `# ${BRAND_NAME_SHORT} — Full Public Knowledge Reference`,
    "",
    `> Bilingual (Arabic RTL & English LTR) factual overview of ${BRAND_NAME_EN} (${BRAND_NAME_AR}) in Morocco.`,
    "",
    "## Brand Identity & Verified Names",
    "",
    `- Canonical Name: ${BRAND_NAME_SHORT}`,
    `- English Full Name: ${BRAND_NAME_EN}`,
    `- Arabic Full Name: ${BRAND_NAME_AR}`,
    `- Alternate Names & Aliases: ${BRAND_ALTERNATE_NAMES.join(" | ")}`,
    `- Canonical Origin: ${siteUrl}`,
    `- Summary Reference: ${siteUrl}/llms.txt`,
    `- Phone: ${phone} (local Moroccan format: 0615789337)`,
    `- Verified Social Profiles: ${SOCIAL_LINKS.map((s) => `${s.platform} (${s.href})`).join(", ")}`,
    "",
    "## Mission & Educational Approach",
    "",
    `- English Overview: ${en.aboutPage.lead}`,
    `- English Background: ${en.aboutPage.historyLead}`,
    `- English Mission: ${en.aboutPage.missionBody}`,
    `- Arabic Overview: ${ar.aboutPage.lead}`,
    `- Arabic Background: ${ar.aboutPage.historyLead}`,
    `- Arabic Mission: ${ar.aboutPage.missionBody}`,
    "",
    "### Methodology",
    "",
    ...en.aboutPage.approachItems.map(
      (item, idx) =>
        `${idx + 1}. **${item.title}** (${ar.aboutPage.approachItems[idx]?.title ?? ""}): ${item.body}`,
    ),
    "",
    "## Program Activity Pillars (Detailed)",
    "",
    ...activities.flatMap((act) => [
      `### ${act.num}. ${act.titleEn} (${act.titleAr})`,
      `- URLs: ${siteUrl}${getLocalizedPath(`/activities/${act.slug}`, "en")} | ${siteUrl}${getLocalizedPath(`/activities/${act.slug}`, "ar")}`,
      `- Summary (EN): ${act.summaryEn}`,
      `- Summary (AR): ${act.summaryAr}`,
      `- Overview (EN): ${act.overviewEn}`,
      `- Overview (AR): ${act.overviewAr}`,
      `- Format (EN): ${act.formatEn}`,
      `- Format (AR): ${act.formatAr}`,
      `- Audience (EN): ${act.audienceEn}`,
      `- Audience (AR): ${act.audienceAr}`,
      "- Highlights (EN):",
      ...act.highlightsEn.map((h) => `  - ${h}`),
      "- Outcomes (EN):",
      ...act.outcomesEn.map((o) => `  - ${o}`),
      "",
    ]),
    `## Active Branches in Morocco (${branches.length})`,
    "",
    ...(branches.length > 0
      ? branches.map((b) => {
          const geo = getBranchGeoNames(b);
          const photoCount = branchPhotoCounts.get(b.id) ?? 0;
          const galleryPart =
            photoCount > 0 ? ` | Gallery (${photoCount} photos): ${siteUrl}/branches/${b.slug}/gallery` : "";
          return `- **${b.nameEn || b.nameAr}** (${b.nameAr}) | Region: ${geo.regionEn} (${geo.regionAr}) | Coordinates: ${b.latitude.toFixed(4)}, ${b.longitude.toFixed(4)} | Page: ${siteUrl}/branches/${b.slug}${galleryPart}`;
        })
      : ["- No active branches currently listed."]),
    "",
    `## Published Events (${events.length})`,
    "",
    ...(events.length > 0
      ? events.map((ev) => {
          const slugOrId = ev.slug || ev.id;
          return `- **${ev.titleEn || ev.titleAr}** (${ev.titleAr}) | Date: ${new Date(ev.date).toISOString().slice(0, 10)} | Location: ${ev.location} | Status: ${ev.ended ? "Completed" : ev.bookingOpen ? "Registration Open" : "Registration Closed"} | URL: ${siteUrl}/events/${slugOrId}`;
        })
      : [
          `- 0 published events are currently stored in the live catalog. Check ${siteUrl}/events or ${siteUrl}/en/events for upcoming announcements.`,
        ]),
    "",
    `## Published Photo Albums (${albumsPage.albums.length})`,
    "",
    ...(albumsPage.albums.length > 0
      ? albumsPage.albums.map(
          (album) =>
            `- **${album.nameEn || album.nameAr}** (${album.nameAr}) | Photos: ${album.photoCount} | URL: ${siteUrl}/gallery/albums/${album.slug}`,
        )
      : [`- 0 published photo albums are currently stored in the live catalog. Check ${siteUrl}/gallery.`]),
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
