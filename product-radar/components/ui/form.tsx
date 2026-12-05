import type { ComponentProps, ReactNode } from "react";

const control =
  "block w-full min-w-0 rounded-md border border-rule bg-page px-3 text-sm text-text placeholder:text-faint " +
  "hover:border-rule-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 " +
  "disabled:opacity-60 aria-[invalid=true]:border-danger";

export function Label({ className = "", ...props }: ComponentProps<"label">) {
  return <label className={`block text-[13px] font-medium text-text ${className}`} {...props} />;
}

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input className={`${control} h-9 ${className}`} {...props} />;
}

export function Textarea({ className = "", ...props }: ComponentProps<"textarea">) {
  return <textarea className={`${control} min-h-24 py-2 leading-relaxed ${className}`} {...props} />;
}

export function Select({ className = "", children, ...props }: ComponentProps<"select">) {
  return (
    <select className={`${control} h-9 appearance-none bg-page pr-8 ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Checkbox({ label, className = "", ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className={`inline-flex min-h-9 cursor-pointer items-center gap-2.5 text-sm text-text ${className}`}>
      <input type="checkbox" className="size-4 shrink-0 accent-accent" {...props} />
      <span>{label}</span>
    </label>
  );
}

type FieldProps = {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  className?: string;
};

export function Field({ label, htmlFor, hint, error, children, className = "" }: FieldProps) {
  return (
    <div className={`grid gap-1.5 ${className}`}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !error ? <p className="text-[13px] text-faint">{hint}</p> : null}
      {error ? (
        <p className="text-[13px] text-danger" id={`${htmlFor}-error`}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
