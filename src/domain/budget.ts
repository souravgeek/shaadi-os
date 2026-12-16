import { BUDGET_BUCKETS, categoryById } from "./config";
import type { Booking, FinalizedVendorRecord, OutsidePayment, PaymentRequest, Side } from "./types";

export interface BudgetInput {
  totalBudget: number;
  flexibilityPct: number;
  budgetSplit: Record<string, number>; // bucket -> pct
  bookings: Booking[];
  decisions: FinalizedVendorRecord[];
  paymentRequests: PaymentRequest[];
  /** Cash, UPI and bank payments made outside the platform: real money. */
  outsidePayments?: OutsidePayment[];
}

export interface BucketLine {
  bucket: string;
  label: string;
  plannedPct: number;
  planned: number;
  committed: number;
  paid: number;
  balance: number; // committed - paid (still owed to vendors)
  remaining: number; // planned - committed (headroom)
  overByPct: number; // >0 when committed exceeds planned
  status: "ok" | "near" | "over";
}

export interface BudgetSummary {
  lines: BucketLine[];
  totals: { planned: number; committed: number; paid: number; balance: number; remaining: number; testPaid: number };
  /** Share of the contingency pot already eaten by over-plan categories (warn at 50% and 80%). */
  contingency: { planned: number; used: number; usedPct: number };
  ceiling: number; // total * (1 + flexibility)
  utilisationPct: number; // committed / total
  paidPct: number; // paid / total
  splitTotalPct: number; // should be 100
  overCeiling: boolean;
}

/** Statuses where the couple's money has actually left their account. */
export const PAID_STATUSES = new Set(["paid_held", "released", "disputed"]);

export function bucketForCategory(categoryId: string): string {
  return categoryById(categoryId)?.bucket ?? "misc";
}

export function plannedAmount(total: number, pct: number): number {
  return Math.round((total * pct) / 100);
}

export function computeBudget(input: BudgetInput): BudgetSummary {
  const committed: Record<string, number> = {};
  const paid: Record<string, number> = {};
  const add = (m: Record<string, number>, k: string, v: number) => (m[k] = (m[k] ?? 0) + v);

  const bookingById = new Map(input.bookings.map((b) => [b.id, b]));
  for (const b of input.bookings) {
    if (b.status === "cancelled") continue;
    add(committed, bucketForCategory(b.categoryId), b.contractAmount);
  }
  // Off-platform decisions carry their own contract amounts; what was paid lives in the
  // outside-payments ledger, so nothing is counted twice.
  for (const d of input.decisions) {
    if (d.decision !== "yes") continue;
    if (d.contractAmount) add(committed, bucketForCategory(d.categoryId), d.contractAmount);
  }
  for (const op of input.outsidePayments ?? []) add(paid, bucketForCategory(op.categoryId ?? "misc"), op.amount);
  // Test-mode payments (Part C §24) are shown separately and never count as real money paid.
  let testPaid = 0;
  for (const pr of input.paymentRequests) {
    if (!PAID_STATUSES.has(pr.status)) continue;
    if (pr.simulated) {
      testPaid += pr.amount;
      continue;
    }
    const booking = bookingById.get(pr.bookingId);
    add(paid, bucketForCategory(booking?.categoryId ?? "misc"), pr.amount);
  }

  const knownBuckets = new Set(BUDGET_BUCKETS.map((b) => b.id));
  const extraBuckets = [...Object.keys(committed), ...Object.keys(paid)].filter((b) => !knownBuckets.has(b));
  const buckets = [...BUDGET_BUCKETS, ...[...new Set(extraBuckets)].map((id) => ({ id, label: id, defaultPct: 0 }))];

  const lines: BucketLine[] = buckets.map((b) => {
    const pct = input.budgetSplit[b.id] ?? 0;
    const planned = plannedAmount(input.totalBudget, pct);
    const c = committed[b.id] ?? 0;
    const p = paid[b.id] ?? 0;
    const overByPct = planned > 0 ? Math.max(0, Math.round(((c - planned) / planned) * 100)) : c > 0 ? 100 : 0;
    const status: BucketLine["status"] = c > planned ? "over" : planned > 0 && c >= planned * 0.9 ? "near" : "ok";
    return {
      bucket: b.id,
      label: b.label,
      plannedPct: pct,
      planned,
      committed: c,
      paid: p,
      balance: c - p,
      remaining: planned - c,
      overByPct,
      status,
    };
  });

  const sum = (k: keyof BucketLine) => lines.reduce((s, l) => s + (l[k] as number), 0);
  const totals = {
    planned: sum("planned"),
    committed: sum("committed"),
    paid: sum("paid"),
    balance: sum("balance"),
    remaining: input.totalBudget - sum("committed"),
    testPaid,
  };
  const contLine = lines.find((l) => l.bucket === "contingency");
  const used = lines.filter((l) => l.bucket !== "contingency").reduce((s, l) => s + Math.max(l.committed - l.planned, 0), 0);
  const contingency = { planned: contLine?.planned ?? 0, used, usedPct: contLine?.planned ? Math.round((used / contLine.planned) * 100) : used > 0 ? 100 : 0 };
  const ceiling = Math.round(input.totalBudget * (1 + input.flexibilityPct / 100));
  return {
    lines,
    totals,
    ceiling,
    utilisationPct: input.totalBudget ? Math.round((totals.committed / input.totalBudget) * 100) : 0,
    paidPct: input.totalBudget ? Math.round((totals.paid / input.totalBudget) * 100) : 0,
    splitTotalPct: Object.values(input.budgetSplit).reduce((s, v) => s + v, 0),
    overCeiling: totals.committed > ceiling,
    contingency,
  };
}

/** Suggest which bucket to borrow from when one is over plan: the one with most headroom. */
export function reallocationSource(lines: BucketLine[], exclude: string): BucketLine | undefined {
  return lines
    .filter((l) => l.bucket !== exclude && l.bucket !== "contingency" && l.remaining > 0)
    .sort((a, b) => b.remaining - a.remaining)[0];
}

// ---------- Two-family expense split ----------
export interface SideSettlement {
  paidBride: number;
  paidGroom: number;
  total: number;
  shareBride: number; // what bride side should have paid
  shareGroom: number;
  transfer?: { from: "bride" | "groom"; to: "bride" | "groom"; amount: number };
}

/**
 * Settlement view: amounts paid by each side vs. agreed share. "both" payments split evenly.
 * brideSharePct is the agreed bride-side share of total spend (default 50).
 */
export function settleSides(payments: { amount: number; side: Side }[], brideSharePct = 50): SideSettlement {
  let paidBride = 0;
  let paidGroom = 0;
  for (const p of payments) {
    if (p.side === "bride") paidBride += p.amount;
    else if (p.side === "groom") paidGroom += p.amount;
    else {
      paidBride += Math.floor(p.amount / 2);
      paidGroom += Math.ceil(p.amount / 2);
    }
  }
  const total = paidBride + paidGroom;
  const shareBride = Math.round((total * brideSharePct) / 100);
  const shareGroom = total - shareBride;
  const diff = paidBride - shareBride;
  const transfer =
    diff > 0
      ? { from: "groom" as const, to: "bride" as const, amount: diff }
      : diff < 0
        ? { from: "bride" as const, to: "groom" as const, amount: -diff }
        : undefined;
  return { paidBride, paidGroom, total, shareBride, shareGroom, transfer };
}
