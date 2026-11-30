import type { ReactNode } from "react";
import { requirePermission } from "@/lib/permissions";

export default async function AdminGalleryLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requirePermission("albums:manage", { redirectOnFail: true });
  return <>{children}</>;
}
