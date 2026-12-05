import Link from "next/link";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth/forms";
import { OFFER_HEADLINE, OFFER_PAYMENT_NOTICE } from "@/config/offer";
import { getCurrentSession } from "@/lib/session";

export const metadata = { title: "Créer un compte" };

export default async function SignUpPage() {
  if (await getCurrentSession()) redirect("/app");
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">Créer un compte</h1>
        <p className="mt-1 text-muted">
          Le compte est gratuit et donne accès aux données de démonstration. L’accès Premium coûte {OFFER_HEADLINE}. {OFFER_PAYMENT_NOTICE}.
        </p>
      </div>
      <div className="rounded-lg border border-rule bg-surface p-5 sm:p-6">
        <SignUpForm />
      </div>
      <p className="text-sm text-muted">
        Déjà un compte ?{" "}
        <Link href="/connexion" className="text-link hover:underline">
          Se connecter
        </Link>
      </p>
    </div>
  );
}
