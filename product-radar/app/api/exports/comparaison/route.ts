import type { NextRequest } from "next/server";
import { validateComparison } from "@/features/compare/conclusion";
import { errorJson, fileDate, pdfResponse } from "@/lib/http";
import { getVisibleProductsByIds } from "@/services/catalog";
import { comparisonReportPdf } from "@/services/exports";
import { breakdownOf, getLatestScore, recomputeScore } from "@/services/scoring";
import { exportUser, UUID } from "../_shared";

export async function GET(request: NextRequest) {
  const auth = await exportUser();
  if ("error" in auth) return auth.error;
  const ids = [...new Set((request.nextUrl.searchParams.get("ids") ?? "").split(",").map((v) => v.trim()).filter((v) => UUID.test(v)))];
  const products = await getVisibleProductsByIds(auth.userId, ids.slice(0, 10));
  const ordered = ids.map((id) => products.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  const blocked = validateComparison(ordered.map((p) => ({ id: p.id, name: p.name, isDemo: p.isDemo, score: null })));
  if (blocked) return errorJson(400, "invalid_selection", blocked);
  const compared = await Promise.all(
    ordered.map(async (product) => {
      const score = breakdownOf(await getLatestScore(product.id)) ?? breakdownOf((await recomputeScore(product.id)).snapshot)!;
      return { product, score };
    }),
  );
  return pdfResponse(await comparisonReportPdf(auth.userId, compared), `product-radar-comparatif-${fileDate()}.pdf`);
}
