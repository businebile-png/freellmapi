import { changePasswordAction, deleteAccountAction, resendVerificationAction, revokeOtherSessionsAction, updateNameAction } from "@/app/(auth)/actions";
import { ButtonLink } from "@/components/ui/button";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Badge, Card, CardBody, CardHeader, DefinitionList, PageHeader, TableWrap, Td, Th } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form";
import { formatDate, formatDateTime } from "@/lib/format";
import { getCurrentSession, requireUser } from "@/lib/session";
import { deviceLabel, listActiveSessions } from "@/services/account";

export const metadata = { title: "Compte" };

export default async function AccountPage() {
  const user = await requireUser("/app/compte");
  const current = await getCurrentSession();
  const sessions = await listActiveSessions(user.id);

  return (
    <>
      <PageHeader title="Compte" description="Profil, sécurité, sessions et données personnelles." />
      <div className="grid gap-4">
        <Card>
          <CardHeader title="Profil" />
          <CardBody className="grid gap-5">
            <DefinitionList
              items={[
                {
                  term: "Adresse e-mail",
                  detail: (
                    <span className="inline-flex flex-wrap items-center gap-2">
                      {user.email}
                      {user.emailVerified ? <Badge tone="positive">Confirmée</Badge> : <Badge tone="warning">À confirmer</Badge>}
                    </span>
                  ),
                },
                { term: "Compte créé le", detail: formatDate(user.createdAt) },
              ]}
            />
            {!user.emailVerified ? (
              <ActionForm action={resendVerificationAction}>
                <SubmitButton variant="secondary" size="sm" pendingLabel="Envoi…">
                  Renvoyer le lien de confirmation
                </SubmitButton>
              </ActionForm>
            ) : null}
            <p className="text-[13px] text-faint">
              L’adresse e-mail sert à rattacher vos achats : pour la changer, écrivez au support depuis la page Contact afin que vos paiements suivent.
            </p>
            <ActionForm action={updateNameAction} className="flex flex-wrap items-end gap-3">
              <Field label="Nom affiché" htmlFor="name" className="min-w-64 flex-1">
                <Input id="name" name="name" required minLength={2} maxLength={80} defaultValue={user.name} autoComplete="name" />
              </Field>
              <SubmitButton variant="secondary">Enregistrer</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Mot de passe" description="Au moins 10 caractères. Après le changement, les autres sessions sont fermées." />
          <CardBody>
            <ActionForm action={changePasswordAction} resetOnSuccess className="grid gap-4 sm:grid-cols-3">
              <Field label="Mot de passe actuel" htmlFor="current">
                <Input id="current" name="current" type="password" required autoComplete="current-password" />
              </Field>
              <Field label="Nouveau mot de passe" htmlFor="password">
                <Input id="password" name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" />
              </Field>
              <Field label="Confirmation" htmlFor="confirm">
                <Input id="confirm" name="confirm" type="password" required minLength={10} maxLength={128} autoComplete="new-password" />
              </Field>
              <div>
                <SubmitButton>Changer le mot de passe</SubmitButton>
              </div>
            </ActionForm>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Sessions actives" description="Chaque connexion reste valable 7 jours au plus." />
          <TableWrap label="Sessions actives">
            <thead>
              <tr>
                <Th>Appareil</Th>
                <Th>Ouverte le</Th>
                <Th>Dernière activité</Th>
                <Th>Expire le</Th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <Td>
                    {deviceLabel(s.userAgent)}
                    {current?.session.id === s.id ? (
                      <span className="ml-2 inline-flex align-middle">
                        <Badge tone="accent">Cet appareil</Badge>
                      </span>
                    ) : null}
                  </Td>
                  <Td className="whitespace-nowrap text-muted">{formatDateTime(s.createdAt)}</Td>
                  <Td className="whitespace-nowrap text-muted">{formatDateTime(s.updatedAt)}</Td>
                  <Td className="whitespace-nowrap text-muted">{formatDateTime(s.expiresAt)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          {sessions.length > 1 ? (
            <div className="border-t border-rule px-5 py-4">
              <ActionForm action={revokeOtherSessionsAction}>
                <SubmitButton variant="secondary">Fermer les autres sessions</SubmitButton>
              </ActionForm>
            </div>
          ) : null}
        </Card>

        <Card>
          <CardHeader title="Vos données" description="Téléchargez tout ce que votre compte contient, dans un fichier JSON lisible." />
          <CardBody>
            <ButtonLink href="/api/compte/donnees" variant="secondary" prefetch={false}>
              Télécharger mes données
            </ButtonLink>
          </CardBody>
        </Card>

        <Card className="border-danger/40">
          <CardHeader title="Supprimer le compte" description="Action définitive : vos fiches, relevés, listes, alertes et analyses sont effacés." />
          <CardBody className="grid gap-4">
            <p className="text-sm text-muted">
              Un accès Premium en cours s’arrête avec la suppression, sans remboursement automatique ; consultez la politique de remboursement avant de supprimer. Les enregistrements de
              paiement sont conservés, détachés du compte, pour les obligations comptables.
            </p>
            <ActionForm action={deleteAccountAction} className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
              <Field label="Mot de passe" htmlFor="delete-password">
                <Input id="delete-password" name="password" type="password" required autoComplete="current-password" />
              </Field>
              <Field label="Saisissez SUPPRIMER" htmlFor="confirmation">
                <Input id="confirmation" name="confirmation" required autoComplete="off" pattern="SUPPRIMER" />
              </Field>
              <div className="flex items-end">
                <SubmitButton variant="danger" pendingLabel="Suppression…">
                  Supprimer définitivement
                </SubmitButton>
              </div>
            </ActionForm>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
