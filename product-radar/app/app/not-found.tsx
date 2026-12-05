import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

export const metadata = { title: "Page introuvable", robots: { index: false } };

/**
 * Shown inside the application shell for an unknown address or a record the
 * signed-in user may not see. The wording never says which of the two it is.
 */
export default function ApplicationNotFound() {
  return (
    <div className="mx-auto grid max-w-xl gap-4 py-16 text-center">
      <p className="tabular text-sm text-faint">Erreur 404</p>
      <h1 className="text-2xl font-semibold text-text">Page introuvable</h1>
      <p className="text-sm text-muted">Cette page n’existe pas, ou la fiche demandée n’existe plus ou ne vous est pas accessible.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/app/produits" className={buttonClasses("secondary")}>Découverte produits</Link>
        <Link href="/app" className={buttonClasses("primary")}>Tableau de bord</Link>
      </div>
    </div>
  );
}
