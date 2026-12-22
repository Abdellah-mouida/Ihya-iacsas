import {
  Compass,
  GraduationCap,
  MessageCircle,
  Users,
  type LucideIcon,
} from "lucide-react";

export const IMAGES = {
  football: "/images/football.jpg",
  prayer: "/images/prayer.jpg",
  gathering: "/images/gathering.jpg",
  groupPortrait: "/images/group-portrait.avif",
  groupPortraitHero: "/images/group-portrait-hero-1800.avif",
  logoCircle: "/images/logo-circle.png",
  defaultPoster: "/images/gathering.jpg",
  eventPoster: "/images/gathering.jpg",
} as const;

/** Resolve the retired group JPG path that may still be stored in database rows. */
export function resolveImageUrl(url: string | null): string | null {
  return url === "/images/group-portrait.jpg" ? IMAGES.groupPortrait : url;
}

export const EVENT = {
  phone: "0615789337",
  phoneHref: "tel:+212615789337",
  bookHref: "/book",
} as const;

export const EVENTS_HREF = "/events";

// ---- Events model -------------------------------------------------------
// A single source of truth for events. `status: "open"` events are open for
// booking and shown at the top of /events; `status: "past"` events populate
// the archive. `isNew` on an open event drives the navbar "new event"
// indicator and can be toggled per event later.
export type EventStatus = "open" | "past";
export type IhyaaEvent = {
  id: string;
  poster: string;
  titleKey: string;
  dateKey: string;
  timeKey?: string;
  locationKey: string;
  status: EventStatus;
  badgeKey?: string;
  bookHref?: string;
  isNew?: boolean;
};

export const EVENTS: IhyaaEvent[] = [];

export const OPEN_EVENTS: IhyaaEvent[] = [];
export const PAST_EVENTS: IhyaaEvent[] = [];
// Drives the navbar "new event" indicator — determined dynamically from DB events.
export const hasNewEvent = false;

// Primary & secondary navigation — wide desktop displays all links, while medium
// desktop (`lg`–`xl`) keeps primary links inline and groups secondary links
// under an accessible "More" menu so auth and booking actions stay uncramped.
export type NavLink = { key: string; href: string; indicator?: boolean };
export const PRIMARY_NAV_LINKS: NavLink[] = [
  { key: "nav.home", href: "/" },
  { key: "nav.about", href: "/about" },
  { key: "nav.activities", href: "/activities" },
  { key: "nav.events", href: "/events", indicator: true },
  { key: "nav.gallery", href: "/gallery" },
];
export const SECONDARY_NAV_LINKS: NavLink[] = [
  { key: "nav.branches", href: "/branches" },
  { key: "nav.contact", href: "/contact" },
];
export const NAV_LINKS: NavLink[] = [...PRIMARY_NAV_LINKS, ...SECONDARY_NAV_LINKS];

// Footer keeps a richer set of links to the dedicated IA pages.
export const FOOTER_LINKS: NavLink[] = [
  { key: "nav.home", href: "/" },
  { key: "nav.about", href: "/about" },
  { key: "nav.activities", href: "/activities" },
  { key: "nav.events", href: "/events" },
  { key: "nav.gallery", href: "/gallery" },
  { key: "nav.branches", href: "/branches" },
  { key: "nav.contact", href: "/contact" },
];

export type Activity = { icon: LucideIcon; num: string; titleKey: string; descKey: string };
export const ACTIVITIES: Activity[] = [
  {
    num: "01",
    icon: Users,
    titleKey: "about.activities.gatherings",
    descKey: "about.activities.gatheringsDescription",
  },
  {
    num: "02",
    icon: Compass,
    titleKey: "about.activities.outings",
    descKey: "about.activities.outingsDescription",
  },
  {
    num: "03",
    icon: MessageCircle,
    titleKey: "about.activities.dialogues",
    descKey: "about.activities.dialoguesDescription",
  },
  {
    num: "04",
    icon: GraduationCap,
    titleKey: "about.activities.training",
    descKey: "about.activities.trainingDescription",
  },
];

export type GalleryItem = { src: string; altKey: string; w: number; h: number };
// Gallery masonry — real "moments" only.
export const GALLERY: GalleryItem[] = [
  { src: IMAGES.gathering, altKey: "gallery.altGathering", w: 590, h: 332 },
  { src: IMAGES.prayer, altKey: "gallery.altPrayer", w: 1280, h: 960 },
  { src: IMAGES.groupPortrait, altKey: "gallery.altGroup", w: 4096, h: 3032 },
  { src: IMAGES.football, altKey: "gallery.altFootball", w: 1280, h: 960 },
];

export type CardPoster = { src: string; altKey: string; w: number; h: number };
export const CARD_POSTERS: CardPoster[] = [];
