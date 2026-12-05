import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/display";
import { OFFER_HEADLINE, OFFER_PAYMENT_NOTICE } from "@/config/offer";
import { query } from "@/lib/search-params";

/** Shown in place of a Premium feature; never a fake or disabled button. */
export function PremiumNotice({ feature }: { feature: string }) {
  return (
    <div className="grid justify-items-start gap-3 rounded-lg border border-rule bg-surface px-5 py-5">
      <div>
        <h2 className="text-base font-semibold text-text">{feature} fait partie de l’accès Premium</h2>
        <p className="mt-1 max-w-prose text-sm text-muted">
          {OFFER_HEADLINE}. {OFFER_PAYMENT_NOTICE}. En attendant, les données de démonstration restent consultables pour découvrir l’outil.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <ButtonLink href="/app/abonnement">Voir l’accès Premium</ButtonLink>
        <ButtonLink href="/app/produits?donnees=demo" variant="secondary">
          Explorer la démonstration
        </ButtonLink>
      </div>
    </div>
  );
}

/** Switch between real data and the clearly labelled demo set. */
export function DataModeSwitch({
  mode,
  premium,
  basePath,
  keep = {},
}: {
  mode: "real" | "demo";
  premium: boolean;
  basePath: string;
  keep?: Record<string, string | undefined>;
}) {
  const realHref = premium ? `${basePath}${query({ ...keep, donnees: undefined })}` : "/app/abonnement?acces=premium";
  const demoHref = `${basePath}${query({ ...keep, donnees: "demo" })}`;
  const item =
    "inline-flex min-h-9 items-center rounded-md px-3 text-sm text-muted hover:text-text aria-[current=true]:bg-raised aria-[current=true]:text-text";
  return (
    <nav aria-label="Type de données" className="inline-flex rounded-lg border border-rule bg-surface p-1">
      <Link href={realHref} aria-current={mode === "real"} className={item}>
        Données réelles{premium ? null : <span className="ml-1.5 text-xs text-faint">(Premium)</span>}
      </Link>
      <Link href={demoHref} aria-current={mode === "demo"} className={item}>
        Démonstration
      </Link>
    </nav>
  );
}

export function DemoNotice() {
  return (
    <Notice tone="warning" title="Données de démonstration">
      Ces produits, concurrents et chiffres sont fictifs. Ils servent à montrer le fonctionnement de l’outil et ne décrivent aucun marché réel.
    </Notice>
  );
}

export function Pagination({ page, pageSize, total, href }: { page: number; pageSize: number; total: number; href: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="tabular text-muted">
        Page {page} sur {pages}, {total} résultats
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <ButtonLink href={href(page - 1)} variant="secondary" size="sm">
            Page précédente
          </ButtonLink>
        ) : null}
        {page < pages ? (
          <ButtonLink href={href(page + 1)} variant="secondary" size="sm">
            Page suivante
          </ButtonLink>
        ) : null}
      </div>
    </nav>
  );
}
