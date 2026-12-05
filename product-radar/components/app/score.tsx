import type { ScoreResult } from "@/features/scoring/radar-score";
import { scoreBand } from "@/features/scoring/radar-score";
import { TREND_LABELS, type TrendStatus } from "@/features/trends/trend";
import { Badge, type BadgeTone } from "@/components/ui/display";
import { formatNumber } from "@/lib/format";

const bandText: Record<ReturnType<typeof scoreBand>["tone"], string> = {
  positive: "text-positive",
  accent: "text-accent-strong",
  warning: "text-warning",
  danger: "text-danger",
};

/** Compact score: "72 / 100", coloured by band, with an optional cap marker. */
export function ScorePill({ total, capped = false }: { total: number | null | undefined; capped?: boolean }) {
  if (total === null || total === undefined) {
    return <span className="text-sm text-faint">Non calculé</span>;
  }
  const band = scoreBand(total);
  return (
    <span className="inline-flex items-baseline gap-1 whitespace-nowrap" title={`${band.label}${capped ? " (score plafonné faute de données)" : ""}`}>
      <span className={`tabular text-base font-semibold ${bandText[band.tone]}`}>{total}</span>
      <span className="text-xs text-faint">/ 100</span>
      {capped ? <span className="text-xs text-warning">plafonné</span> : null}
    </span>
  );
}

const trendTones: Record<TrendStatus, BadgeTone> = {
  emerging: "accent",
  growing: "positive",
  stable: "neutral",
  declining: "danger",
  insufficient: "neutral",
};

export function TrendBadge({ status }: { status: TrendStatus | string | null | undefined }) {
  const value: TrendStatus = status && status in TREND_LABELS ? (status as TrendStatus) : "insufficient";
  return <Badge tone={trendTones[value]}>{TREND_LABELS[value]}</Badge>;
}

/** Horizontal bar drawn with SVG attributes (no inline style, CSP friendly). */
export function MeterBar({ value, max, label }: { value: number; max: number; label: string }) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="h-1.5 w-full" role="img" aria-label={label}>
      <rect x="0" y="0" width="100" height="6" rx="3" className="fill-raised" />
      {ratio > 0 ? <rect x="0" y="0" width={Math.max(2, ratio * 100)} height="6" rx="3" className="fill-accent" /> : null}
    </svg>
  );
}

/** Full, transparent breakdown of a Radar Score. */
export function ScoreBreakdown({ score }: { score: ScoreResult }) {
  const band = scoreBand(score.total);
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <div>
          <p className="text-[13px] text-muted">Score Radar</p>
          <p className="tabular text-4xl font-semibold text-text">
            {score.total}
            <span className="text-lg font-normal text-faint"> / 100</span>
          </p>
        </div>
        <div className="grid gap-1 pb-1">
          <Badge tone={band.tone}>{band.label}</Badge>
          <p className="text-[13px] text-faint">
            Confiance {formatNumber(Math.round(score.confidence * 100))} %, méthode {score.version}
          </p>
        </div>
      </div>
      {score.capped ? (
        <p className="rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-text">
          Score plafonné à 50 : {score.capReason ?? "trop peu de critères disposent de données suffisantes"}. Score brut : {score.rawTotal} / 100.
        </p>
      ) : null}
      <ol className="grid gap-4">
        {score.criteria.map((c) => (
          <li key={c.key} className="grid gap-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-text">{c.label}</span>
              <span className="tabular text-sm text-muted">
                {formatNumber(c.points, 1)} / {c.max}
                {c.sufficient ? null : <span className="ml-2 text-warning">données insuffisantes</span>}
              </span>
            </div>
            <MeterBar value={c.points} max={c.max} label={`${c.label} : ${formatNumber(c.points, 1)} sur ${c.max}`} />
            {c.positives.length || c.negatives.length || c.missing.length ? (
              <ul className="grid gap-0.5 text-[13px] text-muted">
                {c.positives.map((t) => (
                  <li key={`p-${t}`}>
                    <span className="text-positive">Point fort.</span> {t}
                  </li>
                ))}
                {c.negatives.map((t) => (
                  <li key={`n-${t}`}>
                    <span className="text-danger">Point faible.</span> {t}
                  </li>
                ))}
                {c.missing.length ? (
                  <li>
                    <span className="text-warning">Manque.</span> {c.missing.join(", ")}
                  </li>
                ) : null}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
      {score.penalties.length ? (
        <div className="grid gap-1 text-[13px] text-muted">
          <p className="font-medium text-text">Pénalités appliquées</p>
          <ul className="grid gap-0.5">
            {score.penalties.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
