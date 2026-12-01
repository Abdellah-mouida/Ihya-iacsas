import React from "react";
import { ForbiddenView } from "@/components/pages/forbidden-view";

export const metadata = {
  title: "403 - غير مصرح به | برنامج إحياء الشبابي",
  description: "Access forbidden / الدخول غير مصرح به",
  robots: { index: false, follow: false },
};

export default function ForbiddenPage() {
  return <ForbiddenView />;
}
