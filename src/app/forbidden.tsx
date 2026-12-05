import type { Metadata } from "next";
import React from "react";
import { ForbiddenView } from "@/components/pages/forbidden-view";

export const metadata: Metadata = {
  title: "403 | برنامج إحياء الشبابي",
  robots: { index: false, follow: false },
};

export default function Forbidden() {
  return <ForbiddenView />;
}
