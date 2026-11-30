import type { Metadata } from "next";
import { Suspense } from "react";
import { Footer } from "@/components/sections/footer";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { IslamicLoader } from "@/components/common/islamic-loader";
import { ChangePasswordView } from "@/components/auth/change-password-view";

export const metadata: Metadata = {
  title: "تعيين كلمة مرور جديدة | برنامج إحياء الشبابي",
  description: "تعيين كلمة مرور جديدة لحسابك في برنامج إحياء.",
  robots: { index: false, follow: false },
};

export default function ChangePasswordPage() {
  return (
    <>
      <GlassNavbar />
      <main className="relative isolate min-h-screen pt-28 pb-16 px-4 flex flex-col items-center justify-center overflow-hidden z-0">
          <div className="relative z-10 w-full max-w-lg">
          <Suspense
            fallback={
              <div className="flex items-center justify-center p-12">
                <IslamicLoader size="lg" />
              </div>
            }
          >
            <ChangePasswordView />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  );
}
