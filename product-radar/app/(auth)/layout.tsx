import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLink } from "@/components/app/brand";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export const metadata: Metadata = { robots: { index: false, follow: true } };

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <BrandLink href="/" />
        <div className="flex items-center gap-3">
          <Link href="/tarifs" className="text-sm text-muted hover:text-text">
            Tarif
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main id="contenu" className="flex flex-1 items-start justify-center px-4 py-8 sm:py-14">
        <div className="w-full max-w-md">{children}</div>
      </main>
      <footer className="mx-auto flex w-full max-w-6xl flex-wrap gap-x-5 gap-y-2 px-4 py-6 text-[13px] text-faint sm:px-6">
        <Link href="/conditions" className="hover:text-text">
          Conditions
        </Link>
        <Link href="/confidentialite" className="hover:text-text">
          Confidentialité
        </Link>
        <Link href="/contact" className="hover:text-text">
          Contact
        </Link>
      </footer>
    </div>
  );
}
