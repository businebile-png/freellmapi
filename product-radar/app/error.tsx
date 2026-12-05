"use client";

import { ErrorView } from "@/components/ui/error-view";

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main id="contenu" className="flex-1 px-4">
      <ErrorView error={error} retry={retry} homeHref="/" homeLabel="Retour à l’accueil" />
    </main>
  );
}
