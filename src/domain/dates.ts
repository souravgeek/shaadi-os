import { DATE_SIGNALS } from "./config";

const DAY = 86_400_000;

export function parseDate(d: string): Date {
  return new Date(`${d}T00:00:00Z`);
}

export function toISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return toISODate(new Date(parseDate(date).getTime() + days * DAY));
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / DAY);
}

export function today(): string {
  return toISODate(new Date());
}

export interface DateInsight {
  date: string;
  demand: number; // 1-5
  demandLabel: string;
  priceMultiplier: number;
  venueAvailabilityPct: number;
  conflicts: { label: string; severity: "warning" | "info" }[];
}

const DEMAND_LABEL = ["", "Off-season", "Low", "Moderate", "High", "Peak season"];

/**
 * Date insight panel (brief §5 step 7): season demand, venue availability density,
 * price multiplier, and conflicts with tradition-specific avoid windows.
 * availableShare = share of seeded vendors not blocked on that date (computed by caller).
 */
export function dateInsight(date: string, traditionIds: string[], availableShare?: number): DateInsight {
  const month = String(parseDate(date).getUTCMonth() + 1);
  const demand = DATE_SIGNALS.monthDemand[month] ?? 3;
  const dow = parseDate(date).getUTCDay();
  const weekendBump = dow === 0 || dow === 6 ? 0.05 : 0;
  const priceMultiplier = +(DATE_SIGNALS.priceMultiplierByDemand[String(demand)] + weekendBump).toFixed(2);
  const conflicts = DATE_SIGNALS.avoidWindows
    .filter((w) => w.appliesTo.includes("*") || w.appliesTo.some((t) => traditionIds.includes(t)))
    .filter((w) => date >= w.from && date <= w.to)
    .map((w) => ({ label: w.label, severity: (w.severity === "info" ? "info" : "warning") as "warning" | "info" }));
  const venueAvailabilityPct =
    availableShare !== undefined ? Math.round(availableShare * 100) : Math.max(15, 100 - demand * 16);
  return { date, demand, demandLabel: DEMAND_LABEL[demand], priceMultiplier, venueAvailabilityPct, conflicts };
}
