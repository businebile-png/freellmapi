import { ContactForm } from "@/components/marketing/contact-form";
import { MarketingPage } from "@/components/marketing/site";
import { getCurrentSession } from "@/lib/session";

export const metadata = { title: "Contact" };

export default async function ContactPage() {
  const session = await getCurrentSession();
  return (
    <MarketingPage title="Contact" intro="Une question sur l’outil, une commande ou vos données ? Écrivez-nous : la réponse arrive par e-mail.">
      <div className="max-w-2xl rounded-lg border border-rule bg-surface p-5 sm:p-6">
        <ContactForm defaultEmail={session?.user.email ?? ""} defaultName={session?.user.name ?? ""} />
      </div>
    </MarketingPage>
  );
}
