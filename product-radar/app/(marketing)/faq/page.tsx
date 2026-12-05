import { MarketingPage } from "@/components/marketing/site";
import { FAQ } from "@/content/offer-copy";

export const metadata = { title: "Questions fréquentes" };

export default function FaqPage() {
  return (
    <MarketingPage title="Questions fréquentes" intro="Tarif, activation, données, score et limites de l’outil.">
      <div className="grid max-w-3xl gap-2">
        {FAQ.map((item) => (
          <details key={item.question} className="rounded-md border border-rule bg-surface px-4 py-3" open={false}>
            <summary className="cursor-pointer font-medium text-text">{item.question}</summary>
            <p className="mt-2 text-muted">{item.answer}</p>
          </details>
        ))}
      </div>
    </MarketingPage>
  );
}
