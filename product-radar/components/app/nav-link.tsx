"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Navigation link that marks the current section with aria-current. */
export function NavLink({ href, children, exact = false, badge }: { href: string; children: ReactNode; exact?: boolean; badge?: number }) {
  const pathname = usePathname();
  const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      // Close the mobile menu (a <details> element) once a destination is chosen.
      onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}
      className="group flex min-h-10 items-center gap-3 rounded-md px-3 text-sm text-muted hover:bg-raised hover:text-text aria-[current=page]:bg-accent-soft aria-[current=page]:text-text"
    >
      {children}
      {badge ? (
        <span className="tabular ml-auto rounded-sm bg-accent px-1.5 text-xs font-semibold text-accent-ink" aria-label={`${badge} non lues`}>
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </Link>
  );
}
