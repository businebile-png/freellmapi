import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, EmptyState, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { Input, Label } from "@/components/ui/form";
import { formatDateTime } from "@/lib/format";
import { intParam, param, query, type SearchParams } from "@/lib/search-params";
import { listAuditLogs } from "@/services/admin";
import { ROLE_LABELS } from "../labels";

export const metadata = { title: "Journal d’audit" };

const PREFIXES: { value: string; label: string }[] = [
  { value: "", label: "Tout" },
  { value: "billing.", label: "Paiements et accès" },
  { value: "auth.", label: "Authentification" },
  { value: "user.", label: "Rôles" },
  { value: "job.", label: "Automatisations" },
  { value: "demo.", label: "Démonstration" },
  { value: "contact.", label: "Messages" },
  { value: "account.", label: "Données personnelles" },
];

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const action = param(sp, "action").replace(/[^a-z0-9_.]/gi, "").slice(0, 60);
  const page = intParam(sp, "page", 1, 1, 1000);
  const { rows, hasMore } = await listAuditLogs({ action: action || undefined, page });

  return (
    <>
      <PageHeader title="Journal d’audit" description="Actions sensibles avec leur auteur, conservées 12 mois. Le journal ne contient ni mot de passe ni jeton." />
      <div className="grid gap-4">
        <Card>
          <CardBody className="grid gap-3">
            <nav aria-label="Filtrer par domaine" className="flex flex-wrap gap-2">
              {PREFIXES.map((p) => (
                <Link
                  key={p.value || "all"}
                  href={`/admin/journal${query({ action: p.value })}`}
                  aria-current={action === p.value ? "page" : undefined}
                  className="inline-flex min-h-9 items-center rounded-md border border-rule px-3 text-sm text-muted hover:bg-raised hover:text-text aria-[current=page]:border-accent aria-[current=page]:text-text"
                >
                  {p.label}
                </Link>
              ))}
            </nav>
            <form method="get" className="flex flex-wrap items-end gap-3">
              <div className="grid min-w-64 flex-1 gap-1.5">
                <Label htmlFor="action">Début du nom d’action</Label>
                <Input id="action" name="action" defaultValue={action} maxLength={60} placeholder="billing.payment" />
              </div>
              <Button type="submit" variant="secondary">Filtrer</Button>
            </form>
          </CardBody>
        </Card>
        <Card>
          {rows.length === 0 ? (
            <CardBody>
              <EmptyState title="Aucune entrée">Aucune action enregistrée pour ce filtre.</EmptyState>
            </CardBody>
          ) : (
            <TableWrap label="Journal d’audit">
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Action</Th>
                  <Th>Auteur</Th>
                  <Th>Cible</Th>
                  <Th>Détails</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((log) => (
                  <tr key={log.id} className="align-top">
                    <Td className="whitespace-nowrap text-muted">{formatDateTime(log.createdAt)}</Td>
                    <Td><code className="text-[13px]">{log.action}</code></Td>
                    <Td>
                      {log.actorEmail ?? <span className="text-muted">Système</span>}
                      {log.actorRole ? <p className="text-[13px] text-faint">{ROLE_LABELS[log.actorRole] ?? log.actorRole}</p> : null}
                    </Td>
                    <Td className="text-muted">
                      {log.targetType === "user" && log.targetId && log.targetUserExists ? (
                        <Link href={`/admin/utilisateurs/${log.targetId}`} className="text-link">Compte</Link>
                      ) : log.targetType === "user" && log.targetId ? (
                        <>
                          Compte supprimé
                          <p className="text-[13px] break-all text-faint">{log.targetId}</p>
                        </>
                      ) : (
                        <>
                          {log.targetType}
                          {log.targetId ? <p className="text-[13px] break-all text-faint">{log.targetId}</p> : null}
                        </>
                      )}
                    </Td>
                    <Td className="max-w-md">
                      <code className="text-[13px] break-all text-muted">{log.metadata ? JSON.stringify(log.metadata) : ""}</code>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>
        {page > 1 || hasMore ? (
          <nav aria-label="Pagination" className="flex gap-2">
            {page > 1 ? <ButtonLink variant="secondary" href={`/admin/journal${query({ action, page: page - 1 })}`}>Page précédente</ButtonLink> : null}
            {hasMore ? <ButtonLink variant="secondary" href={`/admin/journal${query({ action, page: page + 1 })}`}>Page suivante</ButtonLink> : null}
          </nav>
        ) : null}
      </div>
    </>
  );
}
