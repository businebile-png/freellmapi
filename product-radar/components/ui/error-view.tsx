"use client";

import Link from "next/link";
import { useEffect } from "react";
import { buttonClasses } from "./button";

/** Fallback shown by the route error boundaries. Never displays server details. */
export function ErrorView({ error, retry, homeHref, homeLabel }: { error: unknown; retry: () => void; homeHref: string; homeLabel: string }) {
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div role="alert" className="mx-auto grid max-w-xl gap-4 py-16 text-center">
      <h1 className="text-2xl font-semibold text-text">Cette page n’a pas pu s’afficher</h1>
      <p className="text-sm text-muted">
        Une erreur inattendue est survenue. Vos données n’ont pas été modifiées par cet affichage. Réessayez ; si le problème continue, contactez le support
        {digest ? " en indiquant la référence ci-dessous" : ""}.
      </p>
      {digest ? <p className="text-[13px] text-faint">Référence : {digest}</p> : null}
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => retry()} className={buttonClasses("primary")}>
          Réessayer
        </button>
        <Link href={homeHref} className={buttonClasses("secondary")}>
          {homeLabel}
        </Link>
      </div>
    </div>
  );
}
