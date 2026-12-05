import { csvResponse, errorJson } from "@/lib/http";
import { CSV_TEMPLATES, type ImportKind } from "@/services/imports";

/** CSV templates for the import page (static content, no personal data). */
export async function GET(_: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!(kind in CSV_TEMPLATES)) return errorJson(404, "not_found", "Modèle introuvable.");
  const template = CSV_TEMPLATES[kind as ImportKind];
  return csvResponse(template.content, template.fileName);
}
