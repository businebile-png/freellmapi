import Link from "next/link";
import { Badge, Card, CardBody, EmptyState, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { Input, Label } from "@/components/ui/form";
import { Button, ButtonLink } from "@/components/ui/button";
import { SUBSCRIPTION_STATUS_LABELS } from "@/features/billing/entitlement";
import { formatDate } from "@/lib/format";
import { intParam, param, query, type SearchParams } from "@/lib/search-params";
import { listUsers } from "@/services/admin";
import { ROLE_LABELS } from "../labels";

export const metadata = { title: "Utilisateurs" };

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const q = param(sp, "q").slice(0, 120);
  const page = intParam(sp, "page", 1, 1, 1000);
  const { rows, hasMore } = await listUsers({ q: q || undefined, page });

  return (
    <>
      <PageHeader title="Utilisateurs" description="Comptes, rôles et état de l’accès Premium. Ouvrez un compte pour voir ses paiements et son historique." />
      <div className="grid gap-4">
        <Card>
          <CardBody>
            <form method="get" className="flex flex-wrap items-end gap-3">
              <div className="grid min-w-64 flex-1 gap-1.5">
                <Label htmlFor="q">Rechercher par nom ou adresse e-mail</Label>
                <Input id="q" name="q" type="search" defaultValue={q} maxLength={120} />
              </div>
              <Button type="submit" variant="secondary">Rechercher</Button>
            </form>
          </CardBody>
        </Card>
        <Card>
          {rows.length === 0 ? (
            <CardBody>
              <EmptyState title="Aucun compte trouvé">{q ? "Aucun compte ne correspond à cette recherche." : "Aucun compte pour l’instant."}</EmptyState>
            </CardBody>
          ) : (
            <TableWrap label="Utilisateurs">
              <thead>
                <tr>
                  <Th>Compte</Th>
                  <Th>Adresse</Th>
                  <Th>Rôle</Th>
                  <Th>Accès</Th>
                  <Th>Fin de période</Th>
                  <Th>Créé le</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id}>
                    <Td>
                      <Link href={`/admin/utilisateurs/${u.id}`} className="font-medium text-text hover:text-link">{u.name}</Link>
                      <p className="text-[13px] text-faint">{u.email}</p>
                    </Td>
                    <Td>{u.emailVerified ? <Badge tone="positive">Confirmée</Badge> : <Badge tone="warning">Non confirmée</Badge>}</Td>
                    <Td>{ROLE_LABELS[u.role ?? "user"] ?? u.role}</Td>
                    <Td>
                      {u.suspendedAt ? <Badge tone="danger">Suspendu</Badge> : <span className="text-sm">{SUBSCRIPTION_STATUS_LABELS[u.status ?? "none"]}</span>}
                    </Td>
                    <Td className="whitespace-nowrap text-muted">{u.periodEnd ? formatDate(u.periodEnd) : "Aucune"}</Td>
                    <Td className="whitespace-nowrap text-muted">{formatDate(u.createdAt)}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>
        {page > 1 || hasMore ? (
          <nav aria-label="Pagination" className="flex gap-2">
            {page > 1 ? <ButtonLink variant="secondary" href={`/admin/utilisateurs${query({ q, page: page - 1 })}`}>Page précédente</ButtonLink> : null}
            {hasMore ? <ButtonLink variant="secondary" href={`/admin/utilisateurs${query({ q, page: page + 1 })}`}>Page suivante</ButtonLink> : null}
          </nav>
        ) : null}
      </div>
    </>
  );
}
