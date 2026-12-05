/** Locale-aware formatting helpers (French first; locale is a parameter). */
export const DEFAULT_LOCALE = "fr-FR";
export const DEFAULT_TIME_ZONE = "Europe/Paris";

export function formatDate(value: Date | string | null | undefined, locale = DEFAULT_LOCALE): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: DEFAULT_TIME_ZONE }).format(date);
}

export function formatShortDate(value: Date | string | null | undefined, locale = DEFAULT_LOCALE): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: DEFAULT_TIME_ZONE }).format(date);
}

export function formatDateTime(value: Date | string | null | undefined, locale = DEFAULT_LOCALE): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: DEFAULT_TIME_ZONE }).format(date);
}

export function formatNumber(value: number | null | undefined, digits = 0, locale = DEFAULT_LOCALE): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: 0 })
    .format(value)
    .replaceAll(" ", " ");
}

export function formatPercent(ratio: number | null | undefined, digits = 0, locale = DEFAULT_LOCALE): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) return "—";
  return new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: digits, signDisplay: "exceptZero" })
    .format(ratio)
    .replaceAll(" ", " ");
}

export function formatCents(cents: number | null | undefined, currency = "EUR", locale = DEFAULT_LOCALE): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return "—";
  return new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .format(Math.round(cents) / 100)
    .replaceAll(" ", " ");
}

/** ISO calendar day (YYYY-MM-DD) in UTC. */
export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}
