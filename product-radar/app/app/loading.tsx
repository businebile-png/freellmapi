export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="grid gap-4">
      <div className="h-8 w-64 max-w-full rounded-md bg-raised" />
      <div className="h-4 w-96 max-w-full rounded-md bg-raised" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-lg border border-rule bg-surface" />
        ))}
      </div>
      <div className="h-64 rounded-lg border border-rule bg-surface" />
      <span className="sr-only">Chargement…</span>
    </div>
  );
}
