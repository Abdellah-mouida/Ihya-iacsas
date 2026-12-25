import { prisma } from "@/lib/prisma";
import { getPublicBranchesWithSlugs } from "@/lib/branches/public-data";
import {
  getActivityCatalog,
  getBranchGeoNames,
} from "@/lib/public-catalog";
import { resolveImageUrl } from "@/lib/content";

export type SearchCategory = "event" | "activity" | "branch" | "album" | "page";

export interface SearchResultItem {
  id: string;
  category: SearchCategory;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  url: string;
  badgeAr?: string;
  badgeEn?: string;
  score: number;
  keywords?: string[];
}

export interface PublicSearchResponse {
  query: string;
  normalizedQuery: string;
  total: number;
  counts: Record<SearchCategory | "all", number>;
  results: SearchResultItem[];
}

export function normalizeSearchText(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/\u0640/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[ـ،؛؟.,!?"'()[\]{}«»/\\|_-]+/g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const TRANSLITERATION_SYNONYMS: Array<[string[], string[]]> = [
  [
    [
      "ihyaa",
      "ihya",
      "i7ya",
      "i7yae",
      "ihyaa program",
      "ihyaa chababi",
      "ihyaa youth program",
      "ihyaa youth initiative",
      "ihyaa morocco",
      "ihyaa youth organization",
      "احياء",
      "احياء الشبابي",
      "احياء المغرب",
      "برنامج احياء",
      "برنامج احياء الشبابي",
      "برنامج احياء الشبابي بالمغرب",
      "مبادره احياء",
      "مبادره احياء الشبابيه",
    ],
    ["ihyaa", "ihyaa youth program", "ihyaa chababi", "احياء", "برنامج احياء الشبابي"],
  ],
  [
    ["gatherings", "majlis", "majalis", "لقاءات", "مجالس", "مجلس"],
    ["gatherings", "لقاءات", "مجالس"],
  ],
  [
    ["outings", "sports", "trips", "خرجات", "رحلات", "رياضه"],
    ["outings", "خرجات", "رياضيه"],
  ],
  [
    ["dialogues", "discussions", "حوارات", "نقاشات", "ثقافيه"],
    ["dialogues", "حوارات", "ثقافيه"],
  ],
  [
    ["training", "workshops", "تكوين", "دورات", "ورشات"],
    ["training", "تكوين", "ورشات"],
  ],
  [
    ["events", "فعاليات", "فعاليه", "انشطه"],
    ["events", "activities", "فعاليات", "انشطه"],
  ],
  [
    ["branches", "cities", "locations", "morocco", "فروع", "مدن", "المغرب"],
    ["branches", "فروع", "المغرب"],
  ],
  [
    ["gallery", "photos", "albums", "معرض", "صور", "البومات"],
    ["gallery", "albums", "معرض", "البومات"],
  ],
  [
    ["about", "mission", "من نحن", "عن احياء", "رساله"],
    ["about", "mission", "عن احياء", "رسالتنا"],
  ],
  [
    ["contact", "phone", "تواصل", "اتصل", "هاتف"],
    ["contact", "تواصل"],
  ],
  [["marrakech", "marrakesh", "مراكش"], ["marrakech", "مراكش"]],
  [["agadir", "اكادير"], ["agadir", "اكادير"]],
  [["rabat", "الرباط"], ["rabat", "الرباط"]],
  [["tata", "طاطا"], ["tata", "طاطا"]],
  [["taroudant", "taroudannt", "تارودانت"], ["taroudant", "تارودانت"]],
  [["foum zguid", "فم زكيد"], ["foum zguid", "فم زكيد"]],
  [["ouled teima", "oulad teima", "اولاد تايمه"], ["ouled teima", "اولاد تايمه"]],
];

export function expandBrandSearchTerms(query: string): string[] {
  const norm = normalizeSearchText(query);
  if (!norm) return [];
  const terms = new Set<string>([norm]);
  for (const part of norm.split(" ")) {
    if (part.length >= 2) terms.add(part);
  }
  for (const [triggers, expansions] of TRANSLITERATION_SYNONYMS) {
    if (
      triggers.some((t) => {
        const nt = normalizeSearchText(t);
        return norm === nt || norm.includes(nt) || nt.includes(norm);
      })
    ) {
      for (const exp of expansions) {
        terms.add(normalizeSearchText(exp));
      }
    }
  }
  return Array.from(terms).filter(Boolean);
}

const STATIC_PUBLIC_PAGES: Array<Omit<SearchResultItem, "score">> = [
  {
    id: "page-home",
    category: "page",
    titleAr: "برنامج إحياء الشبابي في المغرب — الصفحة الرئيسية",
    titleEn: "Ihyaa Youth Program in Morocco — Home",
    descriptionAr:
      "لقاءات تربوية، أنشطة شبابية، ورشات تكوينية ومبادرات هادفة تستلهم القيم الإسلامية وتسعى إلى تنمية الشباب.",
    descriptionEn:
      "Discover Ihyaa, a youth initiative in Morocco promoting Islamic values through educational gatherings, youth activities, cultural events and workshops.",
    url: "/",
    badgeAr: "الرئيسية",
    badgeEn: "Home",
    keywords: [
      "ihyaa",
      "ihyaa chababi",
      "ihyaa youth program",
      "ihyaa morocco",
      "ihyaa youth initiative",
      "ihyaa youth organization",
      "إحياء",
      "إحياء الشبابي",
      "برنامج إحياء",
      "مبادرة إحياء الشبابية",
    ],
  },
  {
    id: "page-about",
    category: "page",
    titleAr: "عن برنامج إحياء الشبابي ورسالتنا",
    titleEn: "About Ihyaa & Our Mission",
    descriptionAr:
      "إحياء مبادرة شبابية تربوية في المغرب تعمل على إحياء القيم الإسلامية وبناء بيئة حاضنة للشباب.",
    descriptionEn:
      "Learn about Ihyaa Youth Program in Morocco, our mission, Islamic values, and our four core pillars.",
    url: "/about",
    badgeAr: "عن إحياء",
    badgeEn: "About",
    keywords: ["mission", "values", "ihyaa chababi", "رسالتنا", "عن إحياء", "برنامج إحياء الشبابي"],
  },
  {
    id: "page-activities",
    category: "page",
    titleAr: "أنشطة وبرامج إحياء الشبابية",
    titleEn: "Ihyaa Youth Activities & Pillars",
    descriptionAr: "لقاءات، خرجات، حوارات، وتكوين للشباب في مختلف مدن المغرب.",
    descriptionEn: "Explore Gatherings, Outings, Dialogues, and Training courses across Morocco.",
    url: "/activities",
    badgeAr: "الأنشطة",
    badgeEn: "Activities",
    keywords: ["activities", "gatherings", "outings", "dialogues", "training", "أنشطة", "لقاءات", "خرجات", "حوارات", "تكوين"],
  },
  {
    id: "page-events",
    category: "page",
    titleAr: "فعاليات ومجالس برنامج إحياء",
    titleEn: "Ihyaa Events & Gatherings",
    descriptionAr: "استعرض الفعاليات القادمة والسابقة واحجز مقعدك في لقاءات إحياء بالمغرب.",
    descriptionEn: "Browse upcoming and past Ihyaa gatherings and workshops across Morocco.",
    url: "/events",
    badgeAr: "الفعاليات",
    badgeEn: "Events",
    keywords: ["events", "majalis", "booking", "فعاليات", "مجالس", "حجز"],
  },
  {
    id: "page-gallery",
    category: "page",
    titleAr: "معرض الصور والألبومات",
    titleEn: "Ihyaa Photo Gallery & Albums",
    descriptionAr: "صور موثقة من لقاءات وأنشطة برنامج إحياء الشبابي في مدن المغرب.",
    descriptionEn: "Captured moments and published photo albums from Ihyaa Youth Program gatherings.",
    url: "/gallery",
    badgeAr: "المعرض",
    badgeEn: "Gallery",
    keywords: ["gallery", "photos", "albums", "معرض", "صور", "ألبومات"],
  },
  {
    id: "page-branches",
    category: "page",
    titleAr: "فروع برنامج إحياء في المغرب",
    titleEn: "Ihyaa Branches Across Morocco",
    descriptionAr: "استعرض فروع برنامج إحياء الشبابي في المدن والجهات المغربية.",
    descriptionEn: "Explore active Ihyaa branches across Moroccan cities and regions.",
    url: "/branches",
    badgeAr: "الفروع",
    badgeEn: "Branches",
    keywords: ["branches", "morocco", "cities", "فروع", "المغرب", "المدن"],
  },
  {
    id: "page-contact",
    category: "page",
    titleAr: "تواصل مع برنامج إحياء",
    titleEn: "Contact Ihyaa Youth Program",
    descriptionAr: "أرسل استفسارك أو تواصل عبر الهاتف 0615789337 ومنصات التواصل الرسمية.",
    descriptionEn: "Reach out to the Ihyaa team in Morocco via contact form, phone, or official channels.",
    url: "/contact",
    badgeAr: "تواصل",
    badgeEn: "Contact",
    keywords: ["contact", "phone", "0615789337", "تواصل", "هاتف"],
  },
];

function scoreCandidate(
  item: Omit<SearchResultItem, "score">,
  rawNorm: string,
  expandedTerms: string[],
): number {
  const titleAr = normalizeSearchText(item.titleAr);
  const titleEn = normalizeSearchText(item.titleEn);
  const descAr = normalizeSearchText(item.descriptionAr);
  const descEn = normalizeSearchText(item.descriptionEn);
  const extra = normalizeSearchText((item.keywords ?? []).join(" "));

  let score = 0;

  if (titleAr === rawNorm || titleEn === rawNorm) score += 120;
  if (titleAr.includes(rawNorm) || titleEn.includes(rawNorm)) score += 75;
  if (descAr.includes(rawNorm) || descEn.includes(rawNorm)) score += 35;
  if (extra.includes(rawNorm)) score += 30;

  for (const term of expandedTerms) {
    if (term.length < 2) continue;
    if (titleAr.includes(term) || titleEn.includes(term)) score += 28;
    else if (extra.includes(term)) score += 18;
    else if (descAr.includes(term) || descEn.includes(term)) score += 12;
  }

  return score;
}

export async function searchPublicSite(params: {
  query: string;
  category?: SearchCategory | "all";
  limit?: number;
}): Promise<PublicSearchResponse> {
  const cleanQuery = params.query.trim().slice(0, 120);
  const normalizedQuery = normalizeSearchText(cleanQuery);
  const category = params.category ?? "all";
  const limit = Math.min(40, Math.max(1, params.limit ?? 24));

  const emptyCounts: Record<SearchCategory | "all", number> = {
    all: 0,
    event: 0,
    activity: 0,
    branch: 0,
    album: 0,
    page: 0,
  };

  if (!normalizedQuery) {
    return {
      query: cleanQuery,
      normalizedQuery,
      total: 0,
      counts: emptyCounts,
      results: [],
    };
  }

  const expandedTerms = expandBrandSearchTerms(cleanQuery);

  const [events, branches, albums] = await Promise.all([
    prisma.event
      .findMany({
        orderBy: { date: "desc" },
        take: 40,
        select: {
          id: true,
          slug: true,
          titleAr: true,
          titleEn: true,
          descriptionAr: true,
          descriptionEn: true,
          location: true,
          date: true,
          bookingOpen: true,
        },
      })
      .catch(() => []),
    getPublicBranchesWithSlugs().catch(() => []),
    prisma.album
      .findMany({
        where: { published: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
        take: 40,
        select: {
          id: true,
          slug: true,
          nameAr: true,
          nameEn: true,
          descriptionAr: true,
          descriptionEn: true,
        },
      })
      .catch(() => []),
  ]);

  const pool: Array<Omit<SearchResultItem, "score">> = [
    ...STATIC_PUBLIC_PAGES,
    ...getActivityCatalog().map((act) => ({
      id: `activity-${act.slug}`,
      category: "activity" as const,
      titleAr: act.titleAr,
      titleEn: act.titleEn,
      descriptionAr: act.leadAr,
      descriptionEn: act.leadEn,
      url: `/activities/${act.slug}`,
      badgeAr: "نشاط",
      badgeEn: "Activity",
      keywords: [act.summaryAr, act.summaryEn, ...act.highlightsAr, ...act.highlightsEn, "إحياء", "ihyaa"],
    })),
    ...events.map((ev) => ({
      id: `event-${ev.id}`,
      category: "event" as const,
      titleAr: ev.titleAr,
      titleEn: ev.titleEn || ev.titleAr,
      descriptionAr:
        ev.descriptionAr || `${ev.location} • ${ev.date.toISOString().slice(0, 10)}`,
      descriptionEn:
        ev.descriptionEn || `${ev.location} • ${ev.date.toISOString().slice(0, 10)}`,
      url: `/events/${ev.slug || ev.id}`,
      badgeAr: ev.bookingOpen ? "التسجيل متاح" : "فعالية",
      badgeEn: ev.bookingOpen ? "Open" : "Event",
      keywords: [ev.location, ev.slug ?? "", "إحياء", "ihyaa", "events", "فعاليات"],
    })),
    ...branches.map((branch) => {
      const geo = getBranchGeoNames(branch);
      const enName = branch.nameEn || branch.nameAr;
      return {
        id: `branch-${branch.id}`,
        category: "branch" as const,
        titleAr: `فرع ${branch.nameAr}`,
        titleEn: `${enName} Branch`,
        descriptionAr: `فرع برنامج إحياء الشبابي في ${branch.nameAr} (${geo.regionAr}).`,
        descriptionEn: `Ihyaa Youth Program branch in ${enName} (${geo.regionEn}).`,
        url: `/branches/${branch.slug}`,
        badgeAr: geo.regionAr,
        badgeEn: geo.regionEn,
        keywords: [
          branch.nameAr,
          enName,
          branch.geoId ?? "",
          geo.regionAr,
          geo.regionEn,
          geo.provinceAr ?? "",
          geo.provinceEn ?? "",
          "فروع",
          "branches",
          "إحياء",
          "ihyaa",
        ],
      };
    }),
    ...albums.map((album) => ({
      id: `album-${album.id}`,
      category: "album" as const,
      titleAr: album.nameAr,
      titleEn: album.nameEn || album.nameAr,
      descriptionAr: album.descriptionAr || `ألبوم صور من معرض برنامج إحياء الشبابي`,
      descriptionEn: album.descriptionEn || `Photo album from Ihyaa Youth Program gallery`,
      url: `/gallery/albums/${album.slug}`,
      badgeAr: "ألبوم",
      badgeEn: "Album",
      keywords: [album.slug, "gallery", "معرض", "صور", "إحياء", "ihyaa"],
    })),
  ];

  // Filter out empty resolved assets just in case
  void resolveImageUrl;

  const scoredAll = pool
    .map((item) => ({
      ...item,
      score: scoreCandidate(item, normalizedQuery, expandedTerms),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const counts: Record<SearchCategory | "all", number> = {
    all: scoredAll.length,
    event: 0,
    activity: 0,
    branch: 0,
    album: 0,
    page: 0,
  };

  for (const item of scoredAll) {
    counts[item.category] += 1;
  }

  const filtered =
    category === "all"
      ? scoredAll
      : scoredAll.filter((item) => item.category === category);

  return {
    query: cleanQuery,
    normalizedQuery,
    total: scoredAll.length,
    counts,
    results: filtered.slice(0, limit).map(({ keywords: _kw, ...rest }) => {
      void _kw;
      return rest;
    }),
  };
}
