import { ArrowLeft, Cog, CreditCard, Database, LayoutDashboard, Mail, Menu, ScrollText, Users } from "lucide-react";
import type { ReactNode } from "react";
import { BrandLink } from "@/components/app/brand";
import { NavLink } from "@/components/app/nav-link";
import { Badge } from "@/components/ui/display";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { t } from "@/lib/i18n";

const icon = "size-4 shrink-0";

function Navigation({ newMessages, toReview }: { newMessages: number; toReview: number }) {
  const l = t().admin;
  return (
    <nav aria-label="Navigation de l’administration" className="grid gap-5">
      <ul className="grid gap-0.5">
        <li><NavLink href="/admin" exact><LayoutDashboard className={icon} aria-hidden="true" />{l.overview}</NavLink></li>
        <li><NavLink href="/admin/utilisateurs"><Users className={icon} aria-hidden="true" />{l.users}</NavLink></li>
        <li><NavLink href="/admin/paiements" badge={toReview}><CreditCard className={icon} aria-hidden="true" />{l.payments}</NavLink></li>
        <li><NavLink href="/admin/sources"><Database className={icon} aria-hidden="true" />{l.sources}</NavLink></li>
        <li><NavLink href="/admin/automatisations"><Cog className={icon} aria-hidden="true" />{l.jobs}</NavLink></li>
        <li><NavLink href="/admin/journal"><ScrollText className={icon} aria-hidden="true" />{l.audit}</NavLink></li>
        <li><NavLink href="/admin/messages" badge={newMessages}><Mail className={icon} aria-hidden="true" />{l.messages}</NavLink></li>
      </ul>
      <ul className="grid gap-0.5">
        <li><NavLink href="/app"><ArrowLeft className={icon} aria-hidden="true" />{l.backToApp}</NavLink></li>
      </ul>
    </nav>
  );
}

export function AdminShell({
  children,
  user,
  role,
  newMessages,
  toReview,
}: {
  children: ReactNode;
  user: { name: string; email: string };
  role: "admin" | "support";
  newMessages: number;
  toReview: number;
}) {
  const roleBadge = <Badge tone="accent">{role === "admin" ? "Administrateur" : "Support (lecture et messages)"}</Badge>;
  return (
    <div className="min-h-dvh app:grid app:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="hidden border-r border-rule bg-surface app:sticky app:top-0 app:flex app:h-dvh app:flex-col app:overflow-y-auto">
        <div className="px-4 pt-4 pb-3">
          <BrandLink href="/admin" />
          <p className="mt-1 px-0.5 text-[13px] text-faint">Administration</p>
        </div>
        <div className="flex-1 px-3 pb-4">
          <Navigation newMessages={newMessages} toReview={toReview} />
        </div>
        <div className="border-t border-rule px-6 py-3">
          <p className="truncate text-sm font-medium text-text">{user.name}</p>
          <p className="truncate text-[13px] text-faint">{user.email}</p>
          <div className="mt-2">{roleBadge}</div>
          <ThemeToggle variant="row" className="-mx-3 mt-2 w-[calc(100%+1.5rem)]" />
        </div>
      </aside>

      <header className="sticky top-0 z-30 border-b border-rule bg-surface app:hidden">
        <details className="group">
          <summary className="flex min-h-14 items-center justify-between gap-3 px-4">
            <span className="text-[15px] font-semibold text-text">Administration</span>
            <span className="inline-flex min-h-10 items-center gap-2 rounded-md border border-rule px-3 text-sm text-text">
              <Menu className={icon} aria-hidden="true" />
              {t().nav.menu}
            </span>
          </summary>
          <div className="max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-t border-rule px-3 py-3">
            <Navigation newMessages={newMessages} toReview={toReview} />
            <div className="mt-4 border-t border-rule px-3 pt-3">
              <p className="truncate text-sm text-text">{user.email}</p>
              <div className="mt-2">{roleBadge}</div>
            </div>
            <ThemeToggle variant="row" className="mt-2" />
          </div>
        </details>
      </header>

      <main id="contenu" className="min-w-0 px-4 py-6 sm:px-6 app:px-8 app:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
