import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireRole, roleOf } from "@/lib/session";
import { adminOverview } from "@/services/admin";

export const metadata = { title: { default: "Administration", template: "%s | Administration PRODUCT RADAR" }, robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireRole(["admin", "support"], "/admin");
  const overview = await adminOverview();
  return (
    <AdminShell
      user={{ name: user.name, email: user.email }}
      role={roleOf(user) === "admin" ? "admin" : "support"}
      newMessages={overview.newMessages}
      toReview={overview.paymentsToReview}
    >
      {children}
    </AdminShell>
  );
}
