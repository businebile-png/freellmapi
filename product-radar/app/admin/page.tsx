import Link from "next/link";
import { Badge, Card, CardBody, CardHeader, PageHeader, Stat, TableWrap, Td, Th, type BadgeTone } from "@/components/ui/display";
import { OFFER_HEADLINE, formatPrice } from "@/config/offer";
import { aiGenerativeConfig, env, purchaseUrl } from "@/lib/env";
import { formatDateTime } from "@/lib/format";
import { legalComplete } from "@/lib/legal";
import { mailDeliveryAvailable } from "@/lib/mailer";
import { adminOverview } from "@/services/admin";
import { ebayConfigured } from "@/services/connectors/ebay";
import { JOBS, lastRunByJob } from "@/services/jobs";
import { JOB_STATUS_LABELS } from "./labels";

export const metadata = { title: "Vue d’ensemble" };

type Check = { label: string; level: "ok" | "todo" | "blocking" | "info"; detail: string };

const LEVEL: Record<Check["level"], { label: string; tone: BadgeTone }> = {
  ok: { label: "OK", tone: "positive" },
  info: { label: "Information", tone: "neutral" },
  todo: { label: "À faire", tone: "warning" },
  blocking: { label: "Bloquant", tone: "danger" },
};

function configurationChecks(): Check[] {
  const e = env();
  const production = e.NODE_ENV === "production";
  const checks: Check[] = [];
  checks.push(
    process.env.AUTH_RATE_LIMIT === "off"
      ? { label: "Limitation des tentatives", level: "blocking", detail: "Désactivée par AUTH_RATE_LIMIT=off. Ce réglage est réservé aux tests automatisés." }
      : { label: "Limitation des tentatives", level: "ok", detail: "Active sur la connexion, l’inscription, la réinitialisation et les exports." },
  );
  if (production && process.env.MAIL_OUTBOX_DIR) {
    checks.push({ label: "Envoi des e-mails", level: "blocking", detail: "MAIL_OUTBOX_DIR est défini : les e-mails sont écrits sur disque au lieu d’être envoyés." });
  } else {
    checks.push(
      mailDeliveryAvailable()
        ? { label: "Envoi des e-mails", level: "ok", detail: process.env.MAIL_OUTBOX_DIR ? "Boîte d’envoi de test (fichiers)." : "SMTP configuré." }
        : { label: "Envoi des e-mails", level: production ? "blocking" : "todo", detail: "Aucun SMTP : les liens de confirmation d’adresse et de réinitialisation ne partent pas." },
    );
  }
  checks.push(
    e.SUPPORT_EMAIL
      ? { label: "Adresse du support", level: "ok", detail: "Affichée dans les pages légales ; reçoit une copie des messages." }
      : { label: "Adresse du support", level: "todo", detail: "SUPPORT_EMAIL manquant : les pages légales affichent « À compléter »." },
  );
  checks.push(
    legalComplete()
      ? { label: "Mentions légales", level: "ok", detail: "Identité de l’éditeur, hébergeur et médiateur renseignés." }
      : { label: "Mentions légales", level: "todo", detail: "Variables LEGAL_* incomplètes : à renseigner avant d’ouvrir la vente." },
  );
  checks.push(
    purchaseUrl()
      ? { label: "Lien d’achat Beacons", level: "ok", detail: "Les boutons d’achat sont visibles." }
      : { label: "Lien d’achat Beacons", level: "info", detail: "BEACONS_PRODUCT_URL non défini : les boutons d’achat restent masqués (« vente pas encore ouverte »)." },
  );
  checks.push(
    e.ACTIVATION_DELAY_TEXT
      ? { label: "Délai d’activation annoncé", level: "ok", detail: `« ${e.ACTIVATION_DELAY_TEXT} »` }
      : { label: "Délai d’activation annoncé", level: "todo", detail: "ACTIVATION_DELAY_TEXT non défini : aucune durée n’est promise aux acheteurs." },
  );
  checks.push(
    e.CRON_SECRET
      ? { label: "Automatisations planifiées", level: "ok", detail: "CRON_SECRET défini : /api/cron/{tâche} accepte les appels authentifiés." }
      : { label: "Automatisations planifiées", level: "todo", detail: "CRON_SECRET manquant : les tâches ne tournent que lancées d’ici. Les dates d’accès restent vérifiées à chaque requête." },
  );
  checks.push(
    e.BEACONS_IMPORT_TOKEN
      ? { label: "API d’import des commandes", level: "ok", detail: "Jeton défini : un import automatisé peut appeler /api/admin/beacons/orders/import." }
      : { label: "API d’import des commandes", level: "info", detail: "Désactivée. La saisie manuelle et l’import JSON restent disponibles dans Paiements." },
  );
  checks.push(
    production && !e.APP_URL.startsWith("https://")
      ? { label: "Adresse publique", level: "blocking", detail: "APP_URL doit commencer par https:// en production." }
      : { label: "Adresse publique", level: "ok", detail: e.APP_URL },
  );
  checks.push({
    label: "Analyste génératif",
    level: "info",
    detail: aiGenerativeConfig() ? "Activé (clé et modèle configurés, API payante)." : "Désactivé : l’analyse déterministe reste disponible.",
  });
  checks.push({
    label: "Connecteur eBay",
    level: "info",
    detail: ebayConfigured() ? "Clés configurées." : "Non configuré : les relevés eBay ne sont pas collectés.",
  });
  return checks;
}

export default async function AdminOverviewPage() {
  const [overview, lastRuns] = await Promise.all([adminOverview(), lastRunByJob()]);
  const checks = configurationChecks();
  const failedJobs = [...lastRuns.values()].filter((run) => run.status === "failed");

  return (
    <>
      <PageHeader title="Vue d’ensemble" description={`Offre en vigueur : ${OFFER_HEADLINE}, paiement unique sans renouvellement automatique.`} />
      <div className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Comptes" value={overview.users} detail={`${overview.verifiedUsers} adresse(s) confirmée(s)`} />
          <Stat label="Accès actifs" value={overview.subscriptions.active ?? 0} detail={`${overview.subscriptions.pending ?? 0} en attente, ${overview.subscriptions.expired ?? 0} expiré(s)`} />
          <Stat
            label="Paiements à vérifier"
            value={<Link href="/admin/paiements?revue=a_verifier" className="hover:text-link">{overview.paymentsToReview}</Link>}
            detail="En attente de compte ou de vérification"
          />
          <Stat label="Paiements encaissés" value={overview.paidPayments} detail={`${formatPrice(overview.paidGrossCents)} au total (hors remboursements)`} />
          <Stat label="Messages non traités" value={<Link href="/admin/messages" className="hover:text-link">{overview.newMessages}</Link>} detail="Formulaire de contact" />
          <Stat label="Accès suspendus" value={overview.subscriptions.suspended ?? 0} detail="Suspension manuelle" />
          <Stat label="Produits réels" value={overview.realProducts} detail="Catalogue partagé et fiches des clients" />
          <Stat label="Produits de démonstration" value={overview.demoProducts} detail="Toujours signalés comme fictifs" />
        </div>

        {failedJobs.length ? (
          <Card>
            <CardHeader title="Automatisations en échec" description="Dernière exécution de chaque tâche concernée." />
            <TableWrap label="Automatisations en échec">
              <thead>
                <tr>
                  <Th>Tâche</Th>
                  <Th>Statut</Th>
                  <Th>Date</Th>
                  <Th>Erreur</Th>
                </tr>
              </thead>
              <tbody>
                {failedJobs.map((run) => (
                  <tr key={run.id}>
                    <Td>{JOBS[run.job as keyof typeof JOBS]?.label ?? run.job}</Td>
                    <Td><Badge tone="danger">{JOB_STATUS_LABELS[run.status] ?? run.status}</Badge></Td>
                    <Td className="whitespace-nowrap text-muted">{formatDateTime(run.startedAt)}</Td>
                    <Td className="max-w-md text-muted">{run.error}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </Card>
        ) : null}

        <Card>
          <CardHeader title="Configuration" description="Vérifications faites sur le serveur à chaque affichage. Les valeurs secrètes ne sont jamais affichées." />
          <TableWrap label="Configuration">
            <thead>
              <tr>
                <Th>Élément</Th>
                <Th>État</Th>
                <Th>Détail</Th>
              </tr>
            </thead>
            <tbody>
              {checks.map((check) => (
                <tr key={check.label}>
                  <Td className="font-medium">{check.label}</Td>
                  <Td><Badge tone={LEVEL[check.level].tone}>{LEVEL[check.level].label}</Badge></Td>
                  <Td className="text-muted">{check.detail}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>

        <Card>
          <CardHeader title="Rôles" />
          <CardBody className="grid gap-2 text-sm text-muted">
            <p>Administrateur : toutes les actions, y compris les paiements, les rôles, les suspensions, les automatisations et les données de démonstration.</p>
            <p>Support : consultation des comptes, des paiements et du journal, traitement des messages. Aucune action sur l’argent, les accès ou les rôles.</p>
            <p>Chaque action est enregistrée dans le journal d’audit avec son auteur.</p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
