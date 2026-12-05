import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/forms";
import { Notice } from "@/components/ui/display";
import { param, type SearchParams } from "@/lib/search-params";

export const metadata = { title: "Nouveau mot de passe" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const token = param(sp, "token");
  const error = param(sp, "error");
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">Nouveau mot de passe</h1>
        <p className="mt-1 text-muted">Après l’enregistrement, toutes les sessions ouvertes sont fermées.</p>
      </div>
      {error || !token ? (
        <Notice tone="warning" title="Lien invalide">
          Ce lien a expiré, a déjà servi ou est incomplet.{" "}
          <Link href="/mot-de-passe-oublie" className="text-link underline">
            Demander un nouveau lien
          </Link>
          .
        </Notice>
      ) : (
        <div className="rounded-lg border border-rule bg-surface p-5 sm:p-6">
          <ResetPasswordForm token={token} />
        </div>
      )}
    </div>
  );
}
