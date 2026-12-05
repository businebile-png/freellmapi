import { csvResponse, fileDate } from "@/lib/http";
import { exportWatchlistCsv } from "@/services/exports";
import { exportUser } from "../_shared";

export async function GET() {
  const auth = await exportUser();
  if ("error" in auth) return auth.error;
  return csvResponse(await exportWatchlistCsv(auth.userId), `product-radar-suivi-${fileDate()}.csv`);
}
