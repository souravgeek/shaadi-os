import Link from "next/link";
import { cx } from "@/lib/format";
import type { Severity } from "@/domain/types";

export function ProgressRing({ pct, size = 112, label }: { pct: number; size?: number; label?: string }) {
  const r = size / 2 - 8;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--color-rule)" strokeWidth="6" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--color-maroon-600)" strokeWidth="6" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(pct, 100) / 100)} className="progress-arc" style={{ "--circumference": c } as React.CSSProperties} />
      </svg>
      <div className="absolute text-center">
        <div className="font-serif text-2xl tnum">{pct}%</div>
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
    <div className={cx("budget-bar relative w-full overflow-hidden rounded-full bg-rule", compact ? "h-1.5" : "h-2.5")} role="img" aria-label={`Committed ${Math.round((committed / max) * 100)}% of plan`}>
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
  return <span className={cx("chip", SEV[s])}>{s === "critical" ? "At risk" : s === "warning" ? "Needs attention" : s === "opportunity" ? "Opportunity" : "For your info"}</span>;
}

/** Person chip: name plus relation (Part A §1.2: one assignee chip, not the whole family list). */
export function PersonChip({ name, relation, muted }: { name?: string; relation?: string; muted?: boolean }) {
  if (!name) return <span className="chip border border-dashed border-line text-muted">Unassigned</span>;
  const initials = name.split(" ").map((x) => x[0]).slice(0, 2).join("");
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-xs", muted && "text-muted")}>
      <span className="grid h-5 w-5 place-items-center rounded-full bg-rule text-[10px] font-semibold text-ink">{initials}</span>
      <span>
        {name}
        {relation && <span className="text-muted">, {relation}</span>}
      </span>
    </span>
  );
}

/** Muted status word: on track, needs attention, at risk, done. */
export function Status({ tone, children }: { tone: "ok" | "attention" | "risk" | "done"; children: React.ReactNode }) {
  const t = { ok: "text-henna-600", attention: "text-warn-600", risk: "text-risk-600", done: "text-muted" }[tone];
  return <span className={cx("text-xs font-semibold", t)}>{children}</span>;
}

export function TestModeBanner() {
  return (
    <div className="rounded-[6px] border border-warn-600/30 bg-warn-100 px-3 py-2 text-sm text-warn-600" role="note">
      <strong>Test mode: no real money is moving.</strong> Platform payments here are simulations for learning and demos. Log real cash, UPI or bank payments with "Log a payment I made outside".
    </div>
  );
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

/** Empty states say what goes here, why it matters, and offer one action (Part A §3.5). */
export function Empty({ title, children, href, cta, why }: { title: string; children?: React.ReactNode; href?: string; cta?: string; why?: string }) {
  return (
    <div className="rounded-[10px] border border-dashed border-line px-6 py-8 text-center text-sm text-muted">
      <p className="font-serif text-lg text-ink">{title}</p>
      {why && <p className="mx-auto mt-1 max-w-md">{why}</p>}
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
      <span className="text-marigold-500" aria-hidden>★</span> {rating.toFixed(1)}
      {count !== undefined && <span> ({count})</span>}
    </span>
  );
}
