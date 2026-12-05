import { Notice } from "@/components/ui/display";
import { legalComplete } from "@/lib/legal";

/** Shown on legal pages until a professional has validated them and the identity is complete. */
export function LegalDraftNotice({ updated }: { updated: string }) {
  return (
    <div className="mb-8 grid max-w-3xl gap-3">
      <Notice tone="warning" title="Document en cours de validation">
        Ce texte est un projet rédigé pour PRODUCT RADAR. Il doit être relu par un professionnel du droit avant l’ouverture des ventes
        {legalComplete() ? "." : ", et les informations marquées « À compléter » doivent être renseignées par l’éditeur."}
      </Notice>
      <p className="text-[13px] text-faint">Dernière mise à jour : {updated}</p>
    </div>
  );
}
