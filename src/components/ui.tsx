import Link from "next/link";
import { cx } from "@/lib/format";
import type { Severity } from "@/domain/types";

export function ProgressRing({ pct, size = 112, label }: { pct: number; size?: number; label?: string }) {
  const r = size / 2 - 8;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--color-maroon-100)" strokeWidth="8" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--color-maroon-600)" strokeWidth="8" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(pct, 100) / 100)} />
      </svg>
      <div className="absolute text-center">
        <div className="font-serif text-2xl font-semibold">{pct}%</div>
        {label && <div className="text-[11px] text-muted">{label}</div>}
      </div>
    </div>
  );
}

/** Planned vs committed vs paid bar. Paid sits inside committed. */
export function BudgetBar({ planned, committed, paid, compact }: { planned: number; committed: number; paid: number; compact?: boolean }) {
  const max = Math.max(planned, committed, 1);
  const over = committed > planned;
  return (
    <div className={cx("relative w-full overflow-hidden rounded-full bg-maroon-50", compact ? "h-2" : "h-3")} role="img" aria-label={`Committed ${Math.round((committed / max) * 100)}% of plan`}>
      <div className={cx("absolute inset-y-0 left-0", over ? "bg-risk-600/70" : "bg-marigold-400")} style={{ width: `${(committed / max) * 100}%` }} />
      <div className="absolute inset-y-0 left-0 bg-maroon-600" style={{ width: `${(paid / max) * 100}%` }} />
      {over && <div className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `${(planned / max) * 100}%` }} title="Planned" />}
    </div>
  );
}

const SEV: Record<Severity, string> = {
  critical: "bg-risk-100 text-risk-600",
  warning: "bg-warn-100 text-warn-600",
  info: "bg-info-100 text-info-600",
  opportunity: "bg-henna-100 text-henna-600",
};
export function SeverityChip({ s }: { s: Severity }) {
  return <span className={cx("chip", SEV[s])}>{s === "critical" ? "At risk" : s === "warning" ? "Soon" : s === "opportunity" ? "Opportunity" : "FYI"}</span>;
}

export function Chip({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "good" | "warn" | "risk" | "brand" | "info" }) {
  const t = {
    neutral: "bg-maroon-50 text-muted",
    good: "bg-henna-100 text-henna-600",
    warn: "bg-warn-100 text-warn-600",
    risk: "bg-risk-100 text-risk-600",
    brand: "bg-maroon-100 text-maroon-700",
    info: "bg-info-100 text-info-600",
  }[tone];
  return <span className={cx("chip", t)}>{children}</span>;
}

export function SectionTitle({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <h2 className="font-serif text-lg font-semibold">{title}</h2>
        {sub && <p className="text-sm text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Empty({ title, children, href, cta }: { title: string; children?: React.ReactNode; href?: string; cta?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
      <p className="font-medium text-ink">{title}</p>
      {children}
      {href && cta && (
        <Link href={href} className="btn-secondary mt-3">
          {cta}
        </Link>
      )}
    </div>
  );
}

export function Stars({ rating, count }: { rating: number; count?: number }) {
  return (
    <span className="text-xs text-muted">
      <span className="text-marigold-500">★</span> {rating.toFixed(1)}
      {count !== undefined && <span> ({count})</span>}
    </span>
  );
}
