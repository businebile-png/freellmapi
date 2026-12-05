import Link from "next/link";

/** Radar mark, same drawing as public/brand/logo-mark.svg, coloured with tokens. */
export function BrandMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="14" className="fill-page" />
      <path d="M32 32 L32 10 A22 22 0 0 1 49.6 18.8 Z" className="fill-accent" fillOpacity="0.22" />
      <circle cx="32" cy="32" r="22" fill="none" className="stroke-rule-strong" strokeWidth="2" />
      <circle cx="32" cy="32" r="14" fill="none" className="stroke-rule-strong" strokeWidth="2" />
      <circle cx="32" cy="32" r="6" fill="none" className="stroke-rule-strong" strokeWidth="2" />
      <path d="M32 32 L49.6 18.8" className="stroke-accent" strokeWidth="3" strokeLinecap="round" />
      <circle cx="41.5" cy="20.5" r="3.6" className="fill-accent" />
      <circle cx="32" cy="32" r="2.4" className="fill-text" />
    </svg>
  );
}

export function BrandLink({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex min-h-10 items-center gap-2.5 rounded-md text-[15px] font-semibold text-text">
      <BrandMark />
      <span>PRODUCT RADAR</span>
    </Link>
  );
}
