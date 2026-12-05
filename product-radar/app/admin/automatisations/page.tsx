import { runJobAction } from "@/app/admin/actions";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Badge, Card, CardBody, CardHeader, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { env } from "@/lib/env";
import { formatDateTime, formatNumber } from "@/lib/format";
import { isAdmin, requireRole } from "@/lib/session";
import { JOB_KEYS, JOBS, lastRunByJob, listJobRuns } from "@/services/jobs";
import { JOB_STATUS_LABELS } from "../labels";

export const metadata = { title: "Automatisations" };

function statusTone(status: string): "positive" | "danger" | "neutral" {
  return status === "succeeded" ? "positive" : status === "failed" ? "danger" : "neutral";
}

function duration(ms: number | null): string {
  if (ms === null) return "";
  return ms < 1000 ? `${formatNumber(ms)} ms` : `${formatNumber(ms / 1000, 1)} s`;
}

export default async function AdminJobsPage() {
  const viewer = await requireRole(["admin", "support"]);
  const admin = isAdmin(viewer);
  const [lastRuns, runs] = await Promise.all([lastRunByJob(), listJobRuns(undefined, 50)]);
  const cronReady = Boolean(env().CRON_SECRET);

  return (
    <>
      <PageHeader
        title="Automatisations"
        description="Tâches planifiées avec nouvelles tentatives automatiques. Chaque exécution et chaque tentative sont enregistrées."
      />
      <div className="grid gap-4">
        <Card>
          <TableWrap label="Automatisations">
            <thead>
              <tr>
                <Th>Tâche</Th>
                <Th>Fréquence prévue</Th>
                <Th>Tentatives</Th>
                <Th>Dernière exécution</Th>
                {admin ? <Th>Action</Th> : null}
              </tr>
            </thead>
            <tbody>
              {JOB_KEYS.map((key) => {
                const job = JOBS[key];
                const last = lastRuns.get(key);
                return (
                  <tr key={key} className="align-top">
                    <Td>
                      <span className="font-medium text-text">{job.label}</span>
                      <p className="max-w-md text-[13px] text-faint">{job.description}</p>
                    </Td>
                    <Td className="text-muted">{job.schedule}</Td>
                    <Td className="tabular text-muted">{job.maxAttempts} au maximum</Td>
                    <Td>
                      {last ? (
                        <>
                          <Badge tone={statusTone(last.status)}>{JOB_STATUS_LABELS[last.status] ?? last.status}</Badge>
                          <p className="mt-1 whitespace-nowrap text-[13px] text-faint">{formatDateTime(last.startedAt)}</p>
                        </>
                      ) : (
                        <span className="text-muted">Jamais</span>
                      )}
                    </Td>
                    {admin ? (
                      <Td>
                        <ActionForm action={runJobAction}>
                          <input type="hidden" name="job" value={key} />
                          <SubmitButton variant="secondary" size="sm" pendingLabel="Exécution…">Lancer maintenant</SubmitButton>
                        </ActionForm>
                      </Td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        </Card>

        <Card>
          <CardHeader title="Planification" />
          <CardBody className="grid gap-2 text-sm text-muted">
            <p>
              Un planificateur externe (par exemple les tâches planifiées de l’hébergeur) appelle <code className="text-[13px] text-text">GET /api/cron/&lt;tâche&gt;</code> avec
              l’en-tête <code className="text-[13px] text-text">Authorization: Bearer</code> suivi du secret CRON_SECRET. Tâches :{" "}
              {JOB_KEYS.map((key, i) => (
                <span key={key}>
                  <code className="text-[13px] text-text">{key}</code>
                  {i < JOB_KEYS.length - 1 ? ", " : "."}
                </span>
              ))}
            </p>
            <p>{cronReady ? "CRON_SECRET est configuré." : "CRON_SECRET n’est pas configuré : les appels planifiés sont refusés (503). Les tâches peuvent être lancées d’ici."}</p>
            <p>La fin des accès ne dépend pas de ces tâches : les dates sont vérifiées sur le serveur à chaque requête.</p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Exécutions récentes" description="50 dernières tentatives, toutes tâches confondues." />
          {runs.length === 0 ? (
            <CardBody>
              <p className="text-sm text-muted">Aucune exécution enregistrée.</p>
            </CardBody>
          ) : (
            <TableWrap label="Exécutions récentes">
              <thead>
                <tr>
                  <Th>Début</Th>
                  <Th>Tâche</Th>
                  <Th>Statut</Th>
                  <Th>Tentative</Th>
                  <Th>Origine</Th>
                  <Th>Durée</Th>
                  <Th>Détail</Th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.id} className="align-top">
                    <Td className="whitespace-nowrap text-muted">{formatDateTime(run.startedAt)}</Td>
                    <Td>{JOBS[run.job as keyof typeof JOBS]?.label ?? run.job}</Td>
                    <Td><Badge tone={statusTone(run.status)}>{JOB_STATUS_LABELS[run.status] ?? run.status}</Badge></Td>
                    <Td className="tabular text-muted">{run.attempt} / {run.maxAttempts}</Td>
                    <Td className="text-muted">{run.triggeredBy === "cron" ? "Planifiée" : run.triggeredBy === "admin" ? "Manuelle" : run.triggeredBy}</Td>
                    <Td className="tabular whitespace-nowrap text-muted">{duration(run.durationMs)}</Td>
                    <Td className="max-w-md">
                      <code className="text-[13px] break-all text-muted">{run.error ?? (run.result ? JSON.stringify(run.result) : "")}</code>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>
      </div>
    </>
  );
}
