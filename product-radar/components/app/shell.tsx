import {
  Bell,
  ClipboardList,
  CreditCard,
  Database,
  Download,
  Eye,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageSearch,
  Scale,
  Shield,
  Star,
  Store,
  TrendingUp,
  UserCog,
} from "lucide-react";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/(auth)/actions";
import { BrandLink } from "@/components/app/brand";
import { NavLink } from "@/components/app/nav-link";
import { Badge } from "@/components/ui/display";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import type { Entitlement } from "@/features/billing/entitlement";
import { formatDate } from "@/lib/format";
import { t } from "@/lib/i18n";

const icon = "size-4 shrink-0";

type ShellProps = {
  children: ReactNode;
  user: { name: string; email: string };
  staff: boolean;
  entitlement: Entitlement | null;
  unreadAlerts: number;
};

function AccessBadge({ staff, entitlement }: { staff: boolean; entitlement: Entitlement | null }) {
  if (staff) return <Badge tone="accent">Équipe</Badge>;
  if (entitlement?.premium) return <Badge tone="positive">Premium jusqu’au {formatDate(entitlement.accessEndsAt)}</Badge>;
  return <Badge>Sans accès Premium</Badge>;
}

function Navigation({ staff, unreadAlerts }: { staff: boolean; unreadAlerts: number }) {
  const l = t().nav;
  return (
    <nav aria-label={l.main} className="grid gap-5">
      <ul className="grid gap-0.5">
        <li><NavLink href="/app" exact><LayoutDashboard className={icon} aria-hidden="true" />{l.dashboard}</NavLink></li>
        <li><NavLink href="/app/produits"><PackageSearch className={icon} aria-hidden="true" />{l.products}</NavLink></li>
        <li><NavLink href="/app/tendances"><TrendingUp className={icon} aria-hidden="true" />{l.trends}</NavLink></li>
        <li><NavLink href="/app/concurrence"><Store className={icon} aria-hidden="true" />{l.competitors}</NavLink></li>
        <li><NavLink href="/app/comparer"><Scale className={icon} aria-hidden="true" />{l.compare}</NavLink></li>
        <li><NavLink href="/app/analyste"><ClipboardList className={icon} aria-hidden="true" />{l.analyst}</NavLink></li>
      </ul>
      <ul className="grid gap-0.5">
        <li><NavLink href="/app/favoris"><Star className={icon} aria-hidden="true" />{l.favorites}</NavLink></li>
        <li><NavLink href="/app/suivi"><Eye className={icon} aria-hidden="true" />{l.watchlist}</NavLink></li>
        <li><NavLink href="/app/alertes" badge={unreadAlerts}><Bell className={icon} aria-hidden="true" />{l.alerts}</NavLink></li>
        <li><NavLink href="/app/exports"><Download className={icon} aria-hidden="true" />{l.exports}</NavLink></li>
        <li><NavLink href="/app/sources"><Database className={icon} aria-hidden="true" />{l.sources}</NavLink></li>
        <li><NavLink href="/app/historique"><History className={icon} aria-hidden="true" />{l.history}</NavLink></li>
      </ul>
      <ul className="grid gap-0.5">
        <li><NavLink href="/app/abonnement"><CreditCard className={icon} aria-hidden="true" />{l.subscription}</NavLink></li>
        <li><NavLink href="/app/compte"><UserCog className={icon} aria-hidden="true" />{l.account}</NavLink></li>
        {staff ? <li><NavLink href="/admin"><Shield className={icon} aria-hidden="true" />{l.admin}</NavLink></li> : null}
      </ul>
    </nav>
  );
}

function SignOut() {
  return (
    <form action={signOutAction}>
      <button type="submit" className="flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-sm text-muted hover:bg-raised hover:text-text">
        <LogOut className={icon} aria-hidden="true" />
        {t().nav.signOut}
      </button>
    </form>
  );
}

export function AppShell({ children, user, staff, entitlement, unreadAlerts }: ShellProps) {
  return (
    <div className="min-h-dvh app:grid app:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="hidden border-r border-rule bg-surface app:sticky app:top-0 app:flex app:h-dvh app:flex-col app:overflow-y-auto">
        <div className="px-4 pt-4 pb-3">
          <BrandLink href="/app" />
        </div>
        <div className="flex-1 px-3 pb-4">
          <Navigation staff={staff} unreadAlerts={unreadAlerts} />
        </div>
        <div className="grid gap-2 border-t border-rule px-3 py-3">
          <div className="min-w-0 px-3">
            <p className="truncate text-sm font-medium text-text">{user.name}</p>
            <p className="truncate text-[13px] text-faint">{user.email}</p>
            <div className="mt-2"><AccessBadge staff={staff} entitlement={entitlement} /></div>
          </div>
          <ThemeToggle variant="row" />
          <SignOut />
        </div>
      </aside>

      <header className="sticky top-0 z-30 border-b border-rule bg-surface app:hidden">
        <details className="group">
          <summary className="flex min-h-14 items-center justify-between gap-3 px-4">
            <span className="inline-flex items-center gap-2.5 text-[15px] font-semibold text-text">PRODUCT RADAR</span>
            <span className="inline-flex min-h-10 items-center gap-2 rounded-md border border-rule px-3 text-sm text-text">
              <Menu className={icon} aria-hidden="true" />
              {t().nav.menu}
            </span>
          </summary>
          <div className="max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-t border-rule px-3 py-3">
            <Navigation staff={staff} unreadAlerts={unreadAlerts} />
            <div className="mt-4 grid gap-2 border-t border-rule pt-3">
              <div className="px-3">
                <p className="truncate text-sm text-text">{user.email}</p>
                <div className="mt-2"><AccessBadge staff={staff} entitlement={entitlement} /></div>
              </div>
              <ThemeToggle variant="row" />
              <SignOut />
            </div>
          </div>
        </details>
      </header>

      <main id="contenu" className="min-w-0 px-4 py-6 sm:px-6 app:px-8 app:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
