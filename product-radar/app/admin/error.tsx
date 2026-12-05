"use client";

import { ErrorView } from "@/components/ui/error-view";

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorView error={error} retry={retry} homeHref="/admin" homeLabel="Vue d’ensemble" />;
}
