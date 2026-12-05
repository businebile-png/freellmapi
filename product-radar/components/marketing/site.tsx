import Link from "next/link";
import { Menu } from "lucide-react";
import type { ReactNode } from "react";
import { BrandLink } from "@/components/app/brand";
import { buttonClasses } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { PRODUCT_DISCLAIMER } from "@/content/offer-copy";

const NAV = [
  { href: "/fonctionnalites", label: "Fonctionnalités" },
  { href: "/tarifs", label: "Tarif" },
  { href: "/faq", label: "Questions fréquentes" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="border-b border-rule">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <BrandLink href="/" />
        <nav aria-label="Navigation principale" className="hidden items-center gap-1 lg:flex">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="inline-flex min-h-10 items-center rounded-md px-3 text-sm text-muted hover:text-text">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          <ThemeToggle />
          {signedIn ? (
            <Link href="/app" className={buttonClasses("primary", "sm")}>
              Ouvrir l’application
            </Link>
          ) : (
            <>
              <Link href="/connexion" className={buttonClasses("ghost", "sm")}>
                Connexion
              </Link>
              <Link href="/inscription" className={buttonClasses("primary", "sm")}>
                Créer un compte
              </Link>
            </>
          )}
        </div>
        <details className="relative lg:hidden">
          <summary className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-rule px-3 text-sm text-text">
            <Menu className="size-4" aria-hidden="true" />
            Menu
          </summary>
          <div className="absolute right-0 z-40 mt-2 grid w-64 gap-1 rounded-lg border border-rule bg-surface p-2">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="flex min-h-10 items-center rounded-md px-3 text-sm text-text hover:bg-raised">
                {item.label}
              </Link>
            ))}
            {signedIn ? (
              <Link href="/app" className={buttonClasses("primary", "sm", "mt-1")}>
                Ouvrir l’application
              </Link>
            ) : (
              <>
                <Link href="/connexion" className="flex min-h-10 items-center rounded-md px-3 text-sm text-text hover:bg-raised">
                  Connexion
                </Link>
                <Link href="/inscription" className={buttonClasses("primary", "sm", "mt-1")}>
                  Créer un compte
                </Link>
              </>
            )}
            <ThemeToggle variant="row" className="mt-1 border-t border-rule pt-1" />
          </div>
        </details>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-rule">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-sm sm:px-6 md:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))]">
        <div className="grid content-start gap-2">
          <BrandLink href="/" />
          <p className="max-w-sm text-[13px] text-faint">{PRODUCT_DISCLAIMER}</p>
        </div>
        <nav aria-label="Produit" className="grid content-start gap-2">
          <p className="font-medium text-text">Produit</p>
          <Link href="/fonctionnalites" className="text-muted hover:text-text">
            Fonctionnalités
          </Link>
          <Link href="/tarifs" className="text-muted hover:text-text">
            Tarif
          </Link>
          <Link href="/faq" className="text-muted hover:text-text">
            Questions fréquentes
          </Link>
          <Link href="/contact" className="text-muted hover:text-text">
            Contact
          </Link>
        </nav>
        <nav aria-label="Informations légales" className="grid content-start gap-2">
          <p className="font-medium text-text">Informations légales</p>
          <Link href="/conditions" className="text-muted hover:text-text">
            Conditions générales
          </Link>
          <Link href="/remboursement" className="text-muted hover:text-text">
            Remboursement
          </Link>
          <Link href="/confidentialite" className="text-muted hover:text-text">
            Confidentialité
          </Link>
          <Link href="/mentions-legales" className="text-muted hover:text-text">
            Mentions légales
          </Link>
        </nav>
      </div>
    </footer>
  );
}

/** Typographic wrapper for long-form pages (legal, FAQ). */
export function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="grid max-w-3xl gap-4 text-[15px] leading-relaxed text-muted [&_a]:text-link [&_a]:underline [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-text [&_h3]:mt-2 [&_h3]:font-semibold [&_h3]:text-text [&_li]:ml-5 [&_ol]:list-decimal [&_strong]:text-text [&_ul]:list-disc">
      {children}
    </div>
  );
}

/** Marker for a legal value the owner still has to provide. */
export function ToComplete({ value, label }: { value: string | null; label: string }) {
  return value ? <>{value}</> : <span className="rounded-sm bg-warning-soft px-1 text-warning">[À compléter : {label}]</span>;
}

export function MarketingPage({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-10 sm:px-6 sm:pt-14">
      <h1 className="max-w-3xl text-3xl font-semibold text-text sm:text-4xl">{title}</h1>
      {intro ? <p className="mt-3 max-w-2xl text-lg text-muted">{intro}</p> : null}
      <div className="mt-8">{children}</div>
    </div>
  );
}
