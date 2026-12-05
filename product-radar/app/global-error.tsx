"use client";

import "./globals.css";
import { ErrorView } from "@/components/ui/error-view";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="fr">
      <body className="min-h-dvh px-4">
        <title>Erreur | PRODUCT RADAR</title>
        <ErrorView error={error} retry={retry} homeHref="/" homeLabel="Retour à l’accueil" />
      </body>
    </html>
  );
}
