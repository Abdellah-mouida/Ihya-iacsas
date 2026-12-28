import { MOROCCAN_PROVINCES, MOROCCAN_REGIONS } from "@/data/morocco";
import { IMAGES } from "@/lib/content";
import type { PublicBranch } from "@/lib/branches/types";

export type ActivitySlug = "gatherings" | "outings" | "dialogues" | "training";

export interface ActivityDetail {
  slug: ActivitySlug;
  num: string;
  image: string;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  leadAr: string;
  leadEn: string;
  overviewAr: string;
  overviewEn: string;
  formatAr: string;
  formatEn: string;
  outcomesAr: string[];
  outcomesEn: string[];
  highlightsAr: string[];
  highlightsEn: string[];
  audienceAr: string;
  audienceEn: string;
  imageAltAr: string;
  imageAltEn: string;
}

const ACTIVITY_CATALOG: ActivityDetail[] = [
  {
    slug: "gatherings",
    num: "01",
    image: IMAGES.gathering,
    titleAr: "لقاءات",
    titleEn: "Gatherings",
    summaryAr: "لقاءات شبابية ومجالس تربوية.",
    summaryEn: "Youth gatherings and educational circles.",
    leadAr:
      "مجالس تربوية وإيمانية دورية تجمع الشباب في أجواء أخوية دافئة لإحياء القيم الإسلامية وتبادل التجارب وبناء الصحبة الصالحة.",
    leadEn:
      "Regular educational and faith-centered circles bringing young people together in a welcoming space to nurture Islamic values and meaningful companionship.",
    overviewAr:
      "يركّز مسار اللقاءات على بناء بيئة شبابية مستقرة تجعل من التذكير بالله، والإنصات المتبادل، والصحبة الواعية جزءاً من الحياة اليومية للمشارك، بعيداً عن الجمود أو الوعظ المنفصل عن واقع الشباب المغربي.",
    overviewEn:
      "The Gatherings track builds a welcoming rhythm where spiritual reflection, sincere brotherhood and sisterhood, and practical moral grounding fit naturally into the everyday life of Moroccan youth and university students.",
    formatAr: "جلسات دورية حضورية في إطار مجموعات شبابية متقاربة",
    formatEn: "Recurring in-person circles hosted in welcoming youth groups",
    outcomesAr: [
      "ترسيخ علاقة متوازنة بين القيم الإيمانية والسلوك اليومي",
      "توفير مساحة آمنة للتعارف والتثبيت في المسار الجامعي والمهني",
      "ربط الشباب بمرجعيات قرآنية وتربوية واضحة وملهمة",
    ],
    outcomesEn: [
      "Connect spiritual reminders directly with daily character and study habits",
      "Build trusted peer circles that encourage consistency and mutual care",
      "Anchor youth belonging in clear Quranic and ethical principles",
    ],
    highlightsAr: [
      "مجالس تذكر وتوجيه قيمي بأسلوب شبابي قريب من الواقع",
      "حلقات تعارف وبناء روابط أخوية إيجابية بين المشاركين",
      "مساحات مفتوحة للأسئلة والتأمل في قضايا الشباب اليومية",
    ],
    highlightsEn: [
      "Reflective circles grounded in Islamic values and everyday youth realities",
      "Community-building sessions fostering sincere friendship and mutual support",
      "Guided discussions addressing personal growth, purpose, and belonging",
    ],
    audienceAr: "الشباب والطلبة الباحثون عن صحبة هادفة وبيئة تربوية متوازنة.",
    audienceEn: "Young adults and students seeking purposeful companionship and balanced growth.",
    imageAltAr: "لقاء شبابي ومجلس تربوي ضمن أنشطة برنامج إحياء",
    imageAltEn: "Young participants during an Ihyaa educational youth gathering",
  },
  {
    slug: "outings",
    num: "02",
    image: IMAGES.football,
    titleAr: "خرجات",
    titleEn: "Outings",
    summaryAr: "خرجات ترفيهية وأنشطة رياضية.",
    summaryEn: "Recreational outings and sports activities.",
    leadAr:
      "خرجات جماعية وأنشطة رياضية في الهواء الطلق توازن بين الترفيه المباح، العمل الجماعي، والروح الرياضية.",
    leadEn:
      "Group outdoor outings and sports activities that balance healthy recreation, teamwork, and positive camaraderie.",
    overviewAr:
      "يمزج مسار الخرجات بين الحركة والانفتاح على الطبيعة وروح الفريق، ليمنح الشباب متنفساً صحياً يجدد النشاط البدني والذهني ويكسر عزلة الشاشات في جو من الانضباط والألفة.",
    overviewEn:
      "The Outings track pairs physical movement and open-air exploration with shared responsibility, offering young participants a healthy reset away from screen fatigue while strengthening teamwork and resilience.",
    formatAr: "أنشطة رياضية جماعية ورحلات ميدانية منظمة",
    formatEn: "Organized group excursions and team sports sessions",
    outcomesAr: [
      "تعزيز الصحة البدنية والانضباط الجماعي بروح رياضية عالية",
      "تطوير مهارات التعاون وتحمل المسؤولية أثناء الرحلات الميدانية",
      "ترسيخ الألفة بين المشاركين خارج القاعات المغلقة",
    ],
    outcomesEn: [
      "Encourage physical vitality, fair play, and team spirit",
      "Practice shared planning and responsibility during field trips",
      "Deepen friendships in natural outdoor and athletic settings",
    ],
    highlightsAr: [
      "أنشطة رياضية جماعية تعزز اللياقة البدنية وروح الفريق",
      "رحلات وخرجات ميدانية تتيح استكشاف الطبيعة وبناء الذكريات",
      "تنظيم ميسّر يضمن مشاركة آمنة وممتعة للشباب في مختلف الفروع",
    ],
    highlightsEn: [
      "Team sports and active games promoting fitness and cooperation",
      "Outdoor group excursions designed for shared learning and renewal",
      "Well-coordinated local outings accessible across Ihyaa branches",
    ],
    audienceAr: "الشباب الراغبون في ترفيه نافع يجمع بين النشاط البدني والصحبة الطيبة.",
    audienceEn: "Youth looking for uplifting recreation combining physical activity and camaraderie.",
    imageAltAr: "نشاط رياضي وخرجة شبابية ضمن برنامج إحياء",
    imageAltEn: "Youth sports and recreational outing organized by Ihyaa",
  },
  {
    slug: "dialogues",
    num: "03",
    image: IMAGES.prayer,
    titleAr: "حوارات",
    titleEn: "Dialogues",
    summaryAr: "نقاشات فكرية وحوارات ثقافية.",
    summaryEn: "Intellectual discussions and cultural dialogues.",
    leadAr:
      "جلسات حوارية وثقافية تفتح المجال أمام الشباب لمناقشة الأفكار المعاصرة، تنمية التفكير النقدي، والتعبير باحترام ووعي.",
    leadEn:
      "Interactive cultural and intellectual dialogues encouraging young people to engage contemporary topics thoughtfully and respectfully.",
    overviewAr:
      "يهيئ مسار الحوارات بيئة فكرية رصينة تُدرّب الشباب على طرح الأسئلة الجادة، وتحليل التحولات الثقافية المعاصرة بروح منفتحة تستند إلى العلم والحكمة واحترام الرأي الآخر.",
    overviewEn:
      "The Dialogues track cultivates thoughtful literacy and respectful exchange, giving young participants a structured forum to examine cultural, ethical, and societal questions with depth rather than noise.",
    formatAr: "ندوات تفاعلية، نوادي قراءة، وحلقات نقاش مؤطرة",
    formatEn: "Moderated seminars, reading circles, and interactive roundtables",
    outcomesAr: [
      "الارتقاء بجودة التعبير وبناء الرأي على الحجة والبرهان",
      "تعميق الوعي بقضايا الهوية والثقافة والواقع المغربي المعاصر",
      "ترسيخ آداب الاختلاف والحوار الهادئ بين الشباب",
    ],
    outcomesEn: [
      "Strengthen structured reasoning, clarity of thought, and eloquence",
      "Deepen awareness of cultural identity and contemporary Moroccan realities",
      "Model calm, principled disagreement and attentive listening",
    ],
    highlightsAr: [
      "نقاشات مفتوحة حول الهوية، القيم، والتحديات الثقافية المعاصرة",
      "تنمية مهارات الاستماع الفعّال والحوار البنّاء القائم على الحجة",
      "مشاركات شبابية تشجع المبادرة الفكرية والوعي المجتمعي",
    ],
    highlightsEn: [
      "Open conversations on identity, ethics, and contemporary youth questions",
      "Practice in active listening, constructive debate, and respectful exchange",
      "Peer-led perspectives fostering cultural awareness and discernment",
    ],
    audienceAr: "الشباب المهتمون بالحوار الفكري وتبادل الأفكار بروح منفتحة ومسؤولة.",
    audienceEn: "Young participants interested in thoughtful cultural dialogue and critical reflection.",
    imageAltAr: "جلسة حوارية وتأمل شبابي في برنامج إحياء",
    imageAltEn: "Ihyaa youth cultural dialogue and reflection session",
  },
  {
    slug: "training",
    num: "04",
    image: IMAGES.groupPortrait,
    titleAr: "تكوين",
    titleEn: "Training",
    summaryAr: "دورات تكوينية وورشات تدريبية.",
    summaryEn: "Training courses and workshops.",
    leadAr:
      "ورشات عملية ودورات تكوينية تساعد الشباب على صقل مهاراتهم الشخصية والتواصلية والتنظيمية لخدمة مجتمعهم بفاعلية.",
    leadEn:
      "Practical workshops and structured training courses equipping young people with communication, teamwork, and organizational skills.",
    overviewAr:
      "ينقل مسار التكوين الشباب من الحماس النظري إلى الممارسة المنظمة عبر ورشات تطبيقية في التخطيط، التواصل، وإدارة المبادرات الجماعية بما ينعكس إيجاباً على مسارهم الدراسي والمجتمعي.",
    overviewEn:
      "The Training track bridges good intentions and effective execution through hands-on workshops in communication, project coordination, and personal discipline tailored to young leaders and volunteers.",
    formatAr: "ورشات تطبيقية وتداريب مهارية بإشراف مؤطرين",
    formatEn: "Hands-on workshops and skill labs led by experienced mentors",
    outcomesAr: [
      "اكتساب أدوات عملية في التنظيم والتواصل والعمل ضمن فرق",
      "الربط بين الإتقان المهاري والأمانة القيمية في المبادرات الشبابية",
      "تمكين المشاركين من قيادة أنشطة ومشاريع محلية بفاعلية",
    ],
    outcomesEn: [
      "Gain repeatable methods for team coordination and clear communication",
      "Pair technical excellence with integrity and civic responsibility",
      "Prepare young contributors to organize purposeful local initiatives",
    ],
    highlightsAr: [
      "ورشات تطبيقية في المهارات الحياتية والعمل الجماعي والتنظيم",
      "تأطير عملي يربط بين القيم الأخلاقية والكفاءة المهنية والاجتماعية",
      "مسارات تدريبية تدعم المبادرة الشبابية والتطوع المنظم",
    ],
    highlightsEn: [
      "Hands-on workshops covering teamwork, planning, and communication",
      "Practical mentorship connecting personal character with real-world capability",
      "Skill-building tracks supporting youth initiative and civic volunteering",
    ],
    audienceAr: "الشباب الساعون لتطوير مهاراتهم القيادية والتواصلية والعملية.",
    audienceEn: "Young people eager to develop practical leadership, teamwork, and communication skills.",
    imageAltAr: "مشاركون في ورشة تكوينية لبرنامج إحياء الشبابي",
    imageAltEn: "Participants in an Ihyaa Youth Program training workshop",
  },
];

export function getActivityCatalog(): ActivityDetail[] {
  return ACTIVITY_CATALOG;
}

export function getActivityBySlug(slug: string): ActivityDetail | null {
  const clean = slug.trim().toLowerCase();
  return ACTIVITY_CATALOG.find((item) => item.slug === clean) ?? null;
}

function slugifyAscii(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getPublicBranchSlug(
  branch: Pick<PublicBranch, "id" | "geoId" | "nameEn" | "nameAr">,
): string {
  const geo = branch.geoId ? slugifyAscii(branch.geoId) : "";
  if (geo) return geo;
  const enSlug = branch.nameEn ? slugifyAscii(branch.nameEn) : "";
  if (enSlug) return enSlug;
  const idSlug = slugifyAscii(branch.id.replace(/^branch-/, ""));
  return idSlug || branch.id;
}

export function getBranchGeoNames(
  branch: Pick<PublicBranch, "regionId" | "provinceId">,
): {
  regionAr: string;
  regionEn: string;
  provinceAr: string | null;
  provinceEn: string | null;
} {
  const region = MOROCCAN_REGIONS.find((r) => r.id === branch.regionId);
  const province = branch.provinceId
    ? MOROCCAN_PROVINCES.find((p) => p.id === branch.provinceId)
    : undefined;

  return {
    regionAr: region?.name.ar ?? branch.regionId,
    regionEn: region?.name.en ?? branch.regionId,
    provinceAr: province?.name.ar ?? null,
    provinceEn: province?.name.en ?? null,
  };
}

function normalizeMatchText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/\u0640/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .toLowerCase()
    .trim();
}

export function doesEventMatchBranch(
  eventLocation: string,
  branch: Pick<PublicBranch, "nameAr" | "nameEn" | "geoId">,
): boolean {
  const loc = normalizeMatchText(eventLocation);
  if (!loc) return false;
  const candidates = [branch.nameAr, branch.nameEn ?? "", branch.geoId ?? ""]
    .map(normalizeMatchText)
    .filter((token) => token.length >= 2);
  return candidates.some((token) => loc.includes(token) || token.includes(loc));
}
