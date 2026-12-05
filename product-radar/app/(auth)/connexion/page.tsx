import Link from "next/link";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth/forms";
import { Notice } from "@/components/ui/display";
import { param, type SearchParams } from "@/lib/search-params";
import { getCurrentSession } from "@/lib/session";

export const metadata = { title: "Connexion" };

function safeNext(value: string) {
  return value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") && !value.startsWith("/api/") ? value : "/app";
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const next = safeNext(param(sp, "next"));
  if (await getCurrentSession()) redirect(next);
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">Connexion</h1>
        <p className="mt-1 text-muted">Accédez à vos produits, scores et alertes.</p>
      </div>
      {param(sp, "reinitialise") ? <Notice tone="positive">Mot de passe modifié. Connectez-vous avec le nouveau mot de passe.</Notice> : null}
      {param(sp, "deconnecte") ? <Notice>Vous êtes déconnecté.</Notice> : null}
      <div className="rounded-lg border border-rule bg-surface p-5 sm:p-6">
        <SignInForm next={next} />
      </div>
      <p className="text-sm text-muted">
        Pas encore de compte ?{" "}
        <Link href="/inscription" className="text-link hover:underline">
          Créer un compte
        </Link>
      </p>
    </div>
  );
}
