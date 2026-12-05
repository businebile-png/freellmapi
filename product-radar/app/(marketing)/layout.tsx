import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "@/components/marketing/site";
import { getCurrentSession } from "@/lib/session";

export default async function MarketingLayout({ children }: { children: ReactNode }) {
  const session = await getCurrentSession();
  return (
    <>
      <SiteHeader signedIn={Boolean(session)} />
      <main id="contenu" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
