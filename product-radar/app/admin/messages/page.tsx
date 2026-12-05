import Link from "next/link";
import { deleteMessageAction, markMessageHandledAction } from "@/app/admin/actions";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/ui/client";
import { Badge, Card, CardBody, EmptyState, PageHeader } from "@/components/ui/display";
import { formatDateTime } from "@/lib/format";
import { param, query, type SearchParams } from "@/lib/search-params";
import { isAdmin, requireRole } from "@/lib/session";
import { listContactMessages } from "@/services/contact";

export const metadata = { title: "Messages" };

const FILTERS = [
  { value: "new", label: "Non traités" },
  { value: "handled", label: "Traités" },
  { value: "tous", label: "Tous" },
] as const;

export default async function AdminMessagesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const viewer = await requireRole(["admin", "support"]);
  const admin = isAdmin(viewer);
  const raw = param(sp, "statut");
  const filter = FILTERS.some((f) => f.value === raw) ? raw : "new";
  const messages = await listContactMessages(filter === "tous" ? undefined : (filter as "new" | "handled"));

  return (
    <>
      <PageHeader title="Messages" description="Messages du formulaire de contact, conservés 12 mois. Répondez depuis votre messagerie à l’adresse indiquée." />
      <div className="grid gap-4">
        <nav aria-label="Filtrer les messages" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Link
              key={f.value}
              href={`/admin/messages${query({ statut: f.value === "new" ? "" : f.value })}`}
              aria-current={filter === f.value ? "page" : undefined}
              className="inline-flex min-h-9 items-center rounded-md border border-rule px-3 text-sm text-muted hover:bg-raised hover:text-text aria-[current=page]:border-accent aria-[current=page]:text-text"
            >
              {f.label}
            </Link>
          ))}
        </nav>
        {messages.length === 0 ? (
          <Card>
            <CardBody>
              <EmptyState title="Aucun message">Aucun message pour ce filtre.</EmptyState>
            </CardBody>
          </Card>
        ) : (
          <ul className="grid gap-3">
            {messages.map((m) => (
              <li key={m.id}>
                <Card>
                  <CardBody className="grid gap-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-text">{m.subject}</p>
                        <p className="text-[13px] text-faint">
                          {m.name},{" "}
                          <a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject}`)}`} className="text-link hover:underline">
                            {m.email}
                          </a>
                          , le {formatDateTime(m.createdAt)}
                        </p>
                      </div>
                      {m.status === "new" ? <Badge tone="warning">Non traité</Badge> : <Badge tone="positive">Traité le {formatDateTime(m.handledAt)}</Badge>}
                    </div>
                    <p className="text-sm whitespace-pre-wrap text-text">{m.message}</p>
                    <div className="flex flex-wrap gap-3">
                      {m.status === "new" ? (
                        <ActionForm action={markMessageHandledAction}>
                          <input type="hidden" name="messageId" value={m.id} />
                          <SubmitButton variant="secondary" size="sm">Marquer comme traité</SubmitButton>
                        </ActionForm>
                      ) : null}
                      {admin ? (
                        <ActionForm action={deleteMessageAction}>
                          <input type="hidden" name="messageId" value={m.id} />
                          <ConfirmSubmit confirmMessage="Supprimer définitivement ce message ?">Supprimer</ConfirmSubmit>
                        </ActionForm>
                      ) : null}
                    </div>
                    <p className="text-[13px] text-faint">Référence {m.id}</p>
                  </CardBody>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
