/**
 * Server-side session and permission checks for pages, server actions and
 * route handlers. The browser is never trusted: each check reads the session
 * from the database through Better Auth.
 */
import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { UserRole } from "@/database/schema";
import type { Entitlement } from "@/features/billing/entitlement";
import { getAuth, type SessionUser } from "@/lib/auth";
import { getEntitlement } from "@/services/billing/billing-service";

export const getCurrentSession = cache(async () => getAuth().api.getSession({ headers: await headers() }));

/** Entitlement read once per request (layout and page share it). */
export const entitlementFor = cache((userId: string) => getEntitlement(userId));

export function roleOf(user: Pick<SessionUser, "role">): UserRole {
  return user.role === "admin" || user.role === "support" ? user.role : "user";
}

export const isStaff = (user: Pick<SessionUser, "role">) => roleOf(user) !== "user";
export const isAdmin = (user: Pick<SessionUser, "role">) => roleOf(user) === "admin";

export async function requireUser(next = "/app"): Promise<SessionUser> {
  const current = await getCurrentSession();
  if (!current) redirect(`/connexion?next=${encodeURIComponent(next)}`);
  return current.user;
}

export async function requireRole(roles: UserRole[], next = "/admin"): Promise<SessionUser> {
  const user = await requireUser(next);
  if (!roles.includes(roleOf(user))) redirect("/app?acces=refuse");
  return user;
}

export type PremiumContext = { user: SessionUser; entitlement: Entitlement | null; staff: boolean };

/** Premium modules: active period required (staff keep access for support). */
export async function requirePremium(next = "/app"): Promise<PremiumContext> {
  const user = await requireUser(next);
  if (isStaff(user)) return { user, entitlement: null, staff: true };
  const entitlement = await entitlementFor(user.id);
  if (!entitlement.premium) redirect("/app/abonnement?acces=premium");
  return { user, entitlement, staff: false };
}

export type AccessContext = { user: SessionUser; staff: boolean; premium: boolean; entitlement: Entitlement | null };

/** Signed-in pages that adapt to the access level instead of redirecting. */
export async function getAccessContext(next = "/app"): Promise<AccessContext> {
  const user = await requireUser(next);
  if (isStaff(user)) return { user, staff: true, premium: true, entitlement: null };
  const entitlement = await entitlementFor(user.id);
  return { user, staff: false, premium: entitlement.premium, entitlement };
}

/** Route handler variant: returns a JSON error response instead of redirecting. */
export async function premiumUserForApi(): Promise<{ user: SessionUser } | { error: Response }> {
  const current = await getCurrentSession();
  if (!current) return { error: Response.json({ error: "unauthenticated" }, { status: 401 }) };
  if (isStaff(current.user)) return { user: current.user };
  const entitlement = await getEntitlement(current.user.id);
  if (!entitlement.premium) return { error: Response.json({ error: "premium_required" }, { status: 403 }) };
  return { user: current.user };
}
