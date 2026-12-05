import type { NextRequest } from "next/server";
import { TREND_LABELS, type TrendStatus } from "@/features/trends/trend";
import { csvResponse, fileDate } from "@/lib/http";
import { exportProductsCsv } from "@/services/exports";
import { exportUser } from "../_shared";

export async function GET(request: NextRequest) {
  const auth = await exportUser();
  if ("error" in auth) return auth.error;
  const sp = request.nextUrl.searchParams;
  const mode = sp.get("donnees") === "demo" ? "demo" : "real";
  const trend = sp.get("tendance");
  const minScore = Number.parseInt(sp.get("score") ?? "", 10);
  const sort = sp.get("tri");
  const csv = await exportProductsCsv(auth.userId, {
    mode,
    q: sp.get("q")?.slice(0, 100) || undefined,
    category: sp.get("categorie") || undefined,
    trend: trend && trend in TREND_LABELS ? (trend as TrendStatus) : undefined,
    minScore: Number.isFinite(minScore) && minScore > 0 ? Math.min(100, minScore) : undefined,
    sort: sort === "name" || sort === "recent" ? sort : "score",
  });
  return csvResponse(csv, `product-radar-produits-${mode === "demo" ? "demo-" : ""}${fileDate()}.csv`);
}
