import Link from "next/link";
import { ForgotPasswordForm } from "@/components/auth/forms";

export const metadata = { title: "Mot de passe oublié" };

export default function ForgotPasswordPage() {
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-text">Mot de passe oublié</h1>
        <p className="mt-1 text-muted">Saisissez l’adresse de votre compte : vous recevrez un lien valable une heure pour choisir un nouveau mot de passe.</p>
      </div>
      <div className="rounded-lg border border-rule bg-surface p-5 sm:p-6">
        <ForgotPasswordForm />
      </div>
      <p className="text-sm text-muted">
        <Link href="/connexion" className="text-link hover:underline">
          Retour à la connexion
        </Link>
      </p>
    </div>
  );
}
