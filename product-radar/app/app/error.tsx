"use client";

import { ErrorView } from "@/components/ui/error-view";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorView error={error} retry={retry} homeHref="/app" homeLabel="Tableau de bord" />;
}
