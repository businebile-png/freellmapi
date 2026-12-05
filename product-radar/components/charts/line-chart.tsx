/**
 * Server-rendered SVG charts: one accent series, axis labels in HTML (they
 * stay crisp when the SVG stretches), and the underlying values available in
 * a table for screen readers and for checking.
 */
import { formatNumber, formatShortDate } from "@/lib/format";

export type ChartPoint = { date: string; value: number };

const W = 1000;
const H = 300;
const toTime = (date: string) => Date.parse(`${date.slice(0, 10)}T00:00:00Z`);

function scale(points: ChartPoint[]) {
  const sorted = [...points].sort((a, b) => toTime(a.date) - toTime(b.date));
  const times = sorted.map((p) => toTime(p.date));
  const values = sorted.map((p) => p.value);
  const minT = times[0];
  const spanT = Math.max(1, times[times.length - 1] - minT);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (lo === hi) {
    lo -= Math.abs(lo) * 0.1 || 1;
    hi += Math.abs(hi) * 0.1 || 1;
  }
  const pad = (hi - lo) * 0.08;
  const floor = Math.min(...values) >= 0 ? Math.max(0, lo - pad) : lo - pad;
  const ceil = hi + pad;
  const x = (t: number) => ((t - minT) / spanT) * W;
  const y = (v: number) => H - ((v - floor) / (ceil - floor)) * H;
  return { sorted, times, x, y, floor, ceil };
}

export function LineChart({
  points,
  label,
  unit = "",
  digits = 0,
  format,
}: {
  points: ChartPoint[];
  label: string;
  unit?: string;
  digits?: number;
  /** Optional value formatter (prices in cents, for instance). */
  format?: (value: number) => string;
}) {
  const show = format ?? ((v: number) => `${formatNumber(v, digits)}${unit ? ` ${unit}` : ""}`);
  if (points.length < 2) {
    return <p className="text-sm text-faint">Pas assez de relevés pour tracer une courbe (deux au minimum).</p>;
  }
  const { sorted, times, x, y, floor, ceil } = scale(points);
  const d = sorted.map((p, i) => `${i === 0 ? "M" : "L"}${x(times[i]).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const area = `${d} L${W},${H} L0,${H} Z`;
  const mid = (floor + ceil) / 2;
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const middle = sorted[Math.floor(sorted.length / 2)];
  return (
    <figure className="grid gap-2">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        <div className="tabular flex h-40 flex-col justify-between text-right text-xs text-faint" aria-hidden="true">
          <span>{show(ceil)}</span>
          <span>{show(mid)}</span>
          <span>{show(floor)}</span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-40 w-full overflow-visible" role="img" aria-label={`${label} : ${sorted.length} relevés du ${formatShortDate(first.date)} au ${formatShortDate(last.date)}, dernier ${show(last.value)}`}>
          {[0, H / 2, H].map((gy) => (
            <line key={gy} x1="0" x2={W} y1={gy} y2={gy} className="stroke-rule" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
          <path d={area} className="fill-accent/10" />
          <path d={d} fill="none" className="stroke-accent" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span />
        <div className="tabular mt-1 flex justify-between text-xs text-faint" aria-hidden="true">
          <span>{formatShortDate(first.date)}</span>
          {sorted.length > 2 ? <span>{formatShortDate(middle.date)}</span> : null}
          <span>{formatShortDate(last.date)}</span>
        </div>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-[13px] text-link">Voir les {sorted.length} valeurs</summary>
        <div className="mt-2 max-h-64 overflow-y-auto rounded-md border border-rule">
          <table className="w-full text-left text-[13px]">
            <caption className="sr-only">{label}</caption>
            <thead>
              <tr>
                <th scope="col" className="border-b border-rule px-3 py-1.5 font-medium text-muted">Date</th>
                <th scope="col" className="border-b border-rule px-3 py-1.5 text-right font-medium text-muted">Valeur</th>
              </tr>
            </thead>
            <tbody>
              {[...sorted].reverse().map((p) => (
                <tr key={p.date}>
                  <td className="border-b border-rule/60 px-3 py-1.5 text-text">{formatShortDate(p.date)}</td>
                  <td className="tabular border-b border-rule/60 px-3 py-1.5 text-right text-text">{show(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** Tiny trend line for table rows; decorative, the row shows the figures. */
export function Sparkline({ points, label }: { points: ChartPoint[]; label: string }) {
  if (points.length < 2) return <span className="text-xs text-faint">Pas de série</span>;
  const { sorted, times, x, y } = scale(points);
  const d = sorted.map((p, i) => `${i === 0 ? "M" : "L"}${x(times[i]).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-6 w-20" role="img" aria-label={label}>
      <path d={d} fill="none" className="stroke-accent" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
