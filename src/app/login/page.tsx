import type { Metadata } from "next";
import { Suspense } from "react";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { IslamicLoader } from "@/components/common/islamic-loader";
import { LoginView } from "@/components/auth/login-view";
import { buildPageMetadata, getRequestLocale, getSeoCopy } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    path: "/login",
    title: copy.loginTitle,
    description: copy.loginDesc,
    robots: { index: false, follow: true },
  });
}

export default function LoginPage() {
  return (
    <>
      <GlassNavbar />
      <main className="relative isolate min-h-screen pt-28 pb-16 px-4 flex flex-col items-center justify-center overflow-hidden z-0">
          <div className="relative z-10 w-full max-w-5xl">
          <Suspense
            fallback={
              <div className="flex items-center justify-center p-12">
                <IslamicLoader size="lg" />
              </div>
            }
          >
            <LoginView />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  );
}
