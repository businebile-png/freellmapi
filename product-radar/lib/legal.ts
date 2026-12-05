/**
 * Legal identity shown on the legal pages. Values come from the environment
 * so that no personal or company data is committed to the public repository.
 * A missing value is displayed as an explicit "to complete" marker.
 */
import { env } from "@/lib/env";

export type LegalInfo = {
  publisherName: string | null;
  publisherStatus: string | null;
  publisherAddress: string | null;
  siret: string | null;
  director: string | null;
  contactEmail: string | null;
  vatMention: string | null;
  mediatorName: string | null;
  mediatorUrl: string | null;
  hostName: string | null;
  hostAddress: string | null;
};

export function legalInfo(): LegalInfo {
  const e = env();
  return {
    publisherName: e.LEGAL_PUBLISHER_NAME ?? null,
    publisherStatus: e.LEGAL_PUBLISHER_STATUS ?? null,
    publisherAddress: e.LEGAL_PUBLISHER_ADDRESS ?? null,
    siret: e.LEGAL_SIRET ?? null,
    director: e.LEGAL_DIRECTOR ?? null,
    contactEmail: e.SUPPORT_EMAIL ?? null,
    vatMention: e.LEGAL_VAT_MENTION ?? null,
    mediatorName: e.LEGAL_MEDIATOR_NAME ?? null,
    mediatorUrl: e.LEGAL_MEDIATOR_URL ?? null,
    hostName: e.LEGAL_HOST_NAME ?? null,
    hostAddress: e.LEGAL_HOST_ADDRESS ?? null,
  };
}

/** True when every value required before opening sales is present. */
export function legalComplete(info = legalInfo()): boolean {
  return Boolean(info.publisherName && info.publisherAddress && info.siret && info.contactEmail && info.vatMention && info.mediatorName && info.hostName && info.hostAddress);
}
