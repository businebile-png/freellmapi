/** Helpers for page state kept in the URL (filters, pages, selections). */
export type SearchParams = Record<string, string | string[] | undefined>;

export function param(params: SearchParams, name: string): string {
  const value = params[name];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export function params(params: SearchParams, name: string): string[] {
  const value = params[name];
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list.flatMap((v) => v.split(",")).map((v) => v.trim()).filter(Boolean);
}

export function intParam(params: SearchParams, name: string, fallback: number, min: number, max: number): number {
  const value = Number.parseInt(param(params, name), 10);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

/** Builds "?a=1&b=2" from the current values, dropping empty ones. */
export function query(values: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}
