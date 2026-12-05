import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app/shell";
import { entitlementFor, isStaff, requireUser } from "@/lib/session";
import { unreadAlertCount } from "@/services/alerts";

export const metadata: Metadata = {
  title: { default: "Tableau de bord", template: "%s | PRODUCT RADAR" },
  robots: { index: false, follow: false },
};

/** Every page under /app requires a session, checked on the server. */
export default async function ApplicationLayout({ children }: { children: ReactNode }) {
  const user = await requireUser("/app");
  const staff = isStaff(user);
  const [entitlement, unread] = await Promise.all([staff ? Promise.resolve(null) : entitlementFor(user.id), unreadAlertCount(user.id)]);
  return (
    <AppShell user={{ name: user.name, email: user.email }} staff={staff} entitlement={entitlement} unreadAlerts={unread}>
      {children}
    </AppShell>
  );
}
