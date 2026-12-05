import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

export const metadata = { title: "Page introuvable", robots: { index: false } };

export default function NotFound() {
  return (
    <main id="contenu" className="flex flex-1 items-center px-4">
      <div className="mx-auto grid max-w-xl gap-4 py-16 text-center">
        <p className="tabular text-sm text-faint">Erreur 404</p>
        <h1 className="text-2xl font-semibold text-text">Page introuvable</h1>
        <p className="text-sm text-muted">Cette adresse ne correspond à aucune page, ou la fiche demandée n’existe plus ou ne vous est pas accessible.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/" className={buttonClasses("secondary")}>Accueil</Link>
          <Link href="/app" className={buttonClasses("primary")}>Tableau de bord</Link>
        </div>
      </div>
    </main>
  );
}
