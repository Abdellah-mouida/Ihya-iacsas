import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import {
  Amiri,
  IBM_Plex_Sans_Arabic,
  Montserrat,
  Noto_Kufi_Arabic,
} from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { RouteHistoryTracker } from "@/components/common/route-history-tracker";
import { ThemeMetaColor } from "@/components/common/theme-meta-color";
import { DynamicThemeStyles } from "@/components/common/dynamic-theme-styles";
import { SiteAtmosphere } from "@/components/common/site-atmosphere";
import { SitePointerGlow } from "@/components/common/site-pointer-glow";
import { buildPageMetadata, getRequestLocaleState, getSeoCopy } from "@/lib/seo";

const montserrat = Montserrat({
  variable: "--font-latin",
  subsets: ["latin", "latin-ext"],
  preload: true,
  display: "swap",
  fallback: [
    "system-ui",
    "-apple-system",
    "BlinkMacSystemFont",
    "Segoe UI",
    "Roboto",
    "Helvetica Neue",
    "Arial",
    "sans-serif",
  ],
});

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-arabic-base",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  preload: true,
  display: "swap",
  adjustFontFallback: false,
  fallback: ["Noto Sans Arabic", "Geeza Pro", "Tahoma", "Arial", "sans-serif"],
});

const notoKufiDisplay = Noto_Kufi_Arabic({
  variable: "--font-display-arabic",
  subsets: ["arabic", "latin"],
  preload: false,
  display: "swap",
  adjustFontFallback: false,
  fallback: [
    "IBM Plex Sans Arabic",
    "Noto Sans Arabic",
    "Geeza Pro",
    "Tahoma",
    "Arial",
    "sans-serif",
  ],
});

const amiriQuran = Amiri({
  variable: "--font-quran-base",
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  preload: true,
  display: "swap",
  adjustFontFallback: false,
  fallback: [
    "Amiri Quran",
    "Scheherazade New",
    "Noto Naskh Arabic",
    "Geeza Pro",
    "serif",
  ],
});

export async function generateMetadata(): Promise<Metadata> {
  const { locale, urlLocale } = await getRequestLocaleState();
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    urlLocale,
    path: "/",
    title: copy.homeTitle,
    description: copy.homeDesc,
    rawTitle: true,
    includeVerification: true,
  });
}

export const viewport: Viewport = {
  themeColor: "#faf8f2",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [headerList, localeState] = await Promise.all([
    headers(),
    getRequestLocaleState(),
  ]);
  const { locale, urlLocale, explicitUrlLocale } = localeState;
  const nonce = headerList.get("x-nonce") ?? undefined;
  const dir = locale === "ar" ? "rtl" : "ltr";
  const SpeedInsightsComp =
    process.env.VERCEL_ENV === "production"
      ? (await import("@vercel/speed-insights/next")).SpeedInsights
      : null;
  return (
    <html
      lang={locale}
      dir={dir}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${montserrat.variable} ${ibmPlexArabic.variable} ${notoKufiDisplay.variable} ${amiriQuran.variable} antialiased`}
    >
      <head>
        <link rel="preconnect" href="https://res.cloudinary.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `(function(){try{
var explicitUrl=${explicitUrlLocale ? "true" : "false"};
if(!explicitUrl){
  var l=localStorage.getItem('ihyaa-locale');
  if(l==='en'||l==='ar'){document.documentElement.lang=l;document.documentElement.dir=l==='ar'?'rtl':'ltr';}
}
var t=localStorage.getItem('ihyaa-theme');
var validThemes=['light','sunset','amoled','black'];
if(!t||!validThemes.includes(t)){
  var prefersDark=window.matchMedia('(prefers-color-scheme: dark)').matches;
  t=prefersDark?'black':'light';
}
document.documentElement.setAttribute('data-theme',t);
if(t==='dark'||t==='black'||t==='amoled'){
  document.documentElement.classList.add('dark');
}else{
  document.documentElement.classList.remove('dark');
}
var colors={'light':'#faf8f2','sunset':'#faf3ea','amoled':'#000000','black':'#12101c'};
var c=colors[t]||'#faf8f2';
var m=document.querySelector('meta[name="theme-color"]');
if(!m){m=document.createElement('meta');m.setAttribute('name','theme-color');document.head.appendChild(m);}
m.setAttribute('content',c);
var rm=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var nav=window.navigator||{};
var lowDev=rm||(nav.connection&&nav.connection.saveData)||(typeof nav.deviceMemory==='number'&&nav.deviceMemory<=4)||(typeof nav.hardwareConcurrency==='number'&&nav.hardwareConcurrency<=4);
if(lowDev){document.documentElement.setAttribute('data-perf','low');}
if(!rm){
  document.documentElement.setAttribute('data-motion','on');
  setTimeout(function(){
    var els=document.querySelectorAll('[data-fold-initial="folded"]:not([data-fold-started="true"])');
    for(var i=0;i<els.length;i++){els[i].setAttribute('data-fold-initial','static');}
  },2000);
}
}catch(e){}})();`,
          }}
        />
        <DynamicThemeStyles nonce={nonce} />
      </head>
      <body className="min-h-dvh bg-background text-foreground overflow-x-hidden">
        <ThemeMetaColor />
        <SiteAtmosphere />
        <SitePointerGlow />
        <div className="relative z-10">
          <Providers
            nonce={nonce}
            initialLocale={locale}
            explicitLocale={explicitUrlLocale ? urlLocale : undefined}
          >
            <RouteHistoryTracker />
            {children}
          </Providers>
        </div>
        {SpeedInsightsComp ? <SpeedInsightsComp /> : null}
      </body>
    </html>
  );
}
