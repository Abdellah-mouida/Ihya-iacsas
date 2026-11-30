import { auth } from "@/auth";
import { getUserAccountData } from "@/app/actions/account";
import { ProfileView } from "@/components/profile/profile-view";
import { GlassNavbar } from "@/components/sections/glass-navbar";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "الملف الشخصي | برنامج إحياء الشبابي",
  description: "الملف الشخصي والحجوزات والأنشطة",
  robots: { index: false, follow: false },
};

export default async function ProfilePage() {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login?callbackUrl=/profile");
  }

  const res = await getUserAccountData();
  if (!res.success || !res.data) {
    redirect("/login?callbackUrl=/profile");
  }

  const initialData = res.data;

  return (
    <>
      <GlassNavbar initialSession={session} />
      <main className="relative isolate min-h-screen pt-24 pb-16 px-4 sm:px-6 lg:px-8 overflow-hidden z-0">
          <div className="relative z-10 max-w-5xl mx-auto">
          <ProfileView initialData={initialData} />
        </div>
      </main>
    </>
  );
}
