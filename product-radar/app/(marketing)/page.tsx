import Link from "next/link";
import { MeterBar } from "@/components/app/score";
import { buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/display";
import { OFFER, OFFER_PAYMENT_NOTICE, formatPrice } from "@/config/offer";
import { FAQ, FEATURES, HOW_IT_WORKS, PRODUCT_SUMMARY, PRODUCT_TAGLINE } from "@/content/offer-copy";
import { CRITERIA } from "@/features/scoring/radar-score";
import { param, type SearchParams } from "@/lib/search-params";

export default async function HomePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  return (
    <>
      {param(sp, "compte-supprime") ? (
        <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
          <Notice tone="positive">Votre compte a été supprimé.</Notice>
        </div>
      ) : null}

      <section className="mx-auto grid max-w-6xl gap-8 px-4 pt-12 pb-10 sm:px-6 sm:pt-20 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-end">
        <div>
          <p className="text-[15px] text-accent-strong">{PRODUCT_TAGLINE}</p>
          <h1 className="mt-3 text-4xl leading-tight font-semibold text-text sm:text-5xl">Étudiez un produit avant d’y consacrer votre budget.</h1>
          <p className="mt-5 max-w-xl text-lg text-muted">{PRODUCT_SUMMARY}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/inscription" className={buttonClasses("primary", "lg")}>
              Créer un compte gratuit
            </Link>
            <Link href="/tarifs" className={buttonClasses("secondary", "lg")}>
              Voir le tarif
            </Link>
          </div>
          <p className="mt-4 text-sm text-faint">Le compte gratuit donne accès aux données de démonstration, clairement signalées.</p>
        </div>
        <div className="rounded-lg border border-rule bg-surface p-5">
          <p className="text-[13px] text-muted">Accès Premium</p>
          <p className="tabular mt-1 text-4xl font-semibold text-text">{formatPrice(OFFER.priceCents)}</p>
          <p className="text-muted">pour {OFFER.durationDays} jours d’accès</p>
          <p className="mt-3 text-sm font-medium text-text">{OFFER_PAYMENT_NOTICE}</p>
          <p className="mt-2 text-sm text-muted">Les {OFFER.durationDays} jours commencent à l’activation, après vérification de la commande.</p>
        </div>
      </section>

      <section aria-labelledby="fonctions" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 id="fonctions" className="text-2xl font-semibold text-text">Ce que fait PRODUCT RADAR</h2>
        <p className="mt-2 max-w-2xl text-muted">Chaque fonction ci-dessous existe dans l’application. Les limites sont indiquées là où elles s’appliquent.</p>
        <ul className="mt-8 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="border-t border-rule pt-4">
              <h3 className="font-semibold text-text">{f.title}</h3>
              <p className="mt-1.5 text-sm text-muted">{f.description}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="score" className="border-y border-rule bg-surface/60">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 id="score" className="text-2xl font-semibold text-text">Un score sur 100 que vous pouvez vérifier</h2>
            <p className="mt-3 text-muted">
              Six critères, chacun expliqué : ce qui a rapporté des points, ce qui en a coûté et les données qui manquent. Une donnée absente ne rapporte rien. Quand moins de quatre
              critères disposent de données suffisantes, le score est plafonné à 50 et signalé.
            </p>
            <p className="mt-3 text-muted">Le score aide à décider quoi étudier. Il ne prédit ni ventes ni chiffre d’affaires.</p>
          </div>
          <ul className="grid content-start gap-4">
            {CRITERIA.map((c) => (
              <li key={c.key} className="grid gap-1.5">
                <div className="flex justify-between gap-3 text-sm">
                  <span className="text-text">{c.label}</span>
                  <span className="tabular text-muted">{c.max} points</span>
                </div>
                <MeterBar value={c.max} max={25} label={`${c.label} : ${c.max} points au maximum`} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="etapes" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 id="etapes" className="text-2xl font-semibold text-text">Comment se passe l’accès</h2>
        <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {HOW_IT_WORKS.map((step, i) => (
            <li key={step.title} className="grid content-start gap-2">
              <span className="tabular text-sm text-accent-strong">Étape {i + 1}</span>
              <h3 className="font-semibold text-text">{step.title}</h3>
              <p className="text-sm text-muted">{step.description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="questions" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 id="questions" className="text-2xl font-semibold text-text">Questions fréquentes</h2>
        <div className="mt-6 grid max-w-3xl gap-2">
          {FAQ.slice(0, 5).map((item) => (
            <details key={item.question} className="rounded-md border border-rule bg-surface px-4 py-3">
              <summary className="cursor-pointer font-medium text-text">{item.question}</summary>
              <p className="mt-2 text-sm text-muted">{item.answer}</p>
            </details>
          ))}
        </div>
        <Link href="/faq" className="mt-4 inline-block text-sm text-link hover:underline">
          Toutes les questions
        </Link>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-5 rounded-lg border border-rule bg-surface px-6 py-6">
          <div>
            <h2 className="text-xl font-semibold text-text">Commencez par la démonstration</h2>
            <p className="mt-1 text-muted">Créez un compte gratuit, explorez les données d’exemple, puis passez au Premium quand vous êtes prêt.</p>
          </div>
          <Link href="/inscription" className={buttonClasses("primary", "lg")}>
            Créer un compte gratuit
          </Link>
        </div>
      </section>
    </>
  );
}
