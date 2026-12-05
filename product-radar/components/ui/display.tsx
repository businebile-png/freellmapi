import type { ComponentProps, ReactNode } from "react";

export function Card({ className = "", ...props }: ComponentProps<"section">) {
  return <section className={`rounded-lg border border-rule bg-surface ${className}`} {...props} />;
}

export function CardHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-rule px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-text">{title}</h2>
        {description ? <p className="mt-0.5 text-[13px] text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function CardBody({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={`px-5 py-4 ${className}`} {...props} />;
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-3xl">
        <h1 className="text-2xl font-semibold text-text sm:text-[28px]">{title}</h1>
        {description ? <p className="mt-1.5 text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export type BadgeTone = "neutral" | "accent" | "positive" | "warning" | "danger" | "demo";

const tones: Record<BadgeTone, string> = {
  neutral: "border-rule bg-raised text-muted",
  accent: "border-accent/40 bg-accent-soft text-accent-strong",
  positive: "border-positive/40 bg-positive-soft text-positive",
  warning: "border-warning/40 bg-warning-soft text-warning",
  danger: "border-danger/40 bg-danger-soft text-danger",
  demo: "border-warning/50 bg-warning-soft text-warning",
};

export function Badge({ tone = "neutral", children, title }: { tone?: BadgeTone; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex h-6 items-center whitespace-nowrap rounded-sm border px-2 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function DemoBadge() {
  return (
    <Badge tone="demo" title="Données de démonstration : elles ne décrivent pas un marché réel">
      Démo
    </Badge>
  );
}

export function TableWrap({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="max-w-full overflow-x-auto" role="region" aria-label={label} tabIndex={label ? 0 : undefined}>
      <table className="w-full border-collapse text-left text-sm">{children}</table>
    </div>
  );
}

export function Th({ className = "", ...props }: ComponentProps<"th">) {
  return <th scope="col" className={`border-b border-rule px-3 py-2.5 text-[13px] font-medium whitespace-nowrap text-muted ${className}`} {...props} />;
}

export function Td({ className = "", ...props }: ComponentProps<"td">) {
  return <td className={`border-b border-rule/60 px-3 py-2.5 align-top text-text ${className}`} {...props} />;
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid justify-items-start gap-2 rounded-lg border border-dashed border-rule-strong bg-surface/60 px-5 py-8">
      <h2 className="text-base font-semibold text-text">{title}</h2>
      {children ? <div className="max-w-prose text-sm text-muted">{children}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export type NoticeTone = "info" | "warning" | "danger" | "positive";

const noticeTones: Record<NoticeTone, string> = {
  info: "border-accent/30 bg-accent-soft/60",
  warning: "border-warning/40 bg-warning-soft",
  danger: "border-danger/40 bg-danger-soft",
  positive: "border-positive/40 bg-positive-soft",
};

export function Notice({ tone = "info", title, children }: { tone?: NoticeTone; title?: string; children: ReactNode }) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`rounded-md border px-4 py-3 text-sm ${noticeTones[tone]}`}>
      {title ? <p className="font-semibold text-text">{title}</p> : null}
      <div className={title ? "mt-1 text-muted" : "text-muted"}>{children}</div>
    </div>
  );
}

export function Stat({ label, value, detail }: { label: string; value: ReactNode; detail?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border border-rule bg-surface px-4 py-3.5">
      <p className="text-[13px] text-muted">{label}</p>
      <p className="tabular mt-1 text-2xl font-semibold text-text">{value}</p>
      {detail ? <p className="mt-0.5 text-[13px] text-faint">{detail}</p> : null}
    </div>
  );
}

export function DefinitionList({ items }: { items: { term: string; detail: ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-2.5 text-sm sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      {items.map((item) => (
        <div key={item.term} className="contents">
          <dt className="text-muted">{item.term}</dt>
          <dd className="min-w-0 text-text">{item.detail}</dd>
        </div>
      ))}
    </dl>
  );
}

export function TextLink({ className = "", ...props }: ComponentProps<"a">) {
  return <a className={`text-link underline-offset-[3px] hover:underline ${className}`} {...props} />;
}
