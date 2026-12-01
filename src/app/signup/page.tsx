import type { Metadata } from "next";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { SignUpView } from "@/components/auth/signup-view";
import { buildPageMetadata, getRequestLocale, getSeoCopy } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const copy = getSeoCopy(locale);
  return buildPageMetadata({
    locale,
    path: "/signup",
    title: copy.signupTitle,
    description: copy.signupDesc,
    robots: { index: false, follow: true },
  });
}

export default function SignUpPage() {
  return (
    <>
      <GlassNavbar />
      <main className="min-h-screen pt-16 sm:pt-20">
        <SignUpView />
      </main>
      <Footer />
    </>
  );
}
