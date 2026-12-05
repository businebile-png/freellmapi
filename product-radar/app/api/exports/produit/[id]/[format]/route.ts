import { csvResponse, errorJson, fileDate, pdfResponse } from "@/lib/http";
import { getVisibleProductsByIds } from "@/services/catalog";
import { exportMetricsCsv, productReportPdf } from "@/services/exports";
import { exportUser, UUID } from "../../../_shared";

export async function GET(_: Request, { params }: { params: Promise<{ id: string; format: string }> }) {
  const { id, format } = await params;
  if (!UUID.test(id) || (format !== "pdf" && format !== "csv")) return errorJson(404, "not_found", "Export introuvable.");
  const auth = await exportUser();
  if ("error" in auth) return auth.error;
  const [product] = await getVisibleProductsByIds(auth.userId, [id]);
  if (!product) return errorJson(404, "not_found", "Produit introuvable.");
  const base = `product-radar-${product.slug}${product.isDemo ? "-demo" : ""}-${fileDate()}`;
  if (format === "csv") return csvResponse(await exportMetricsCsv(auth.userId, product), `${base}.csv`);
  return pdfResponse(await productReportPdf(auth.userId, product), `${base}.pdf`);
}
