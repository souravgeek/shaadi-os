import { categoryById } from "./config";
import { reallocationSource, type BudgetSummary } from "./budget";
import { daysBetween, dateInsight } from "./dates";
import type { EventHeadcount } from "./guests";
import { slaBreached } from "./leads";
import type { Progress } from "./progress";
import type {
  Booking,
  Lead,
  PaymentRequest,
  Suggestion,
  SuggestionState,
  Vendor,
  Wedding,
  WeddingEvent,
} from "./types";

export interface SuggestionContext {
  now: string; // ISO datetime
  today: string; // ISO date
  wedding: Wedding;
  events: WeddingEvent[];
  progress: Progress;
  budget: BudgetSummary;
  bookings: Booking[];
  leads: Lead[];
  vendorsById: Map<string, Vendor>;
  paymentRequests: PaymentRequest[];
  headcounts: EventHeadcount[];
  /** per category: share of local vendors already blocked on the main date (0..1) */
  bookedShareOnDate: Record<string, number>;
  /** per category: count of verified vendors in budget and free on the date */
  openInBudget: Record<string, number>;
  states: SuggestionState[];
}

const SEVERITY_RANK = { critical: 0, warning: 1, opportunity: 2, info: 3 } as const;

/**
 * Rule-based nudge engine (brief §6.8). An LLM layer can re-rank and re-phrase these later;
 * the rules stay the source of truth so nothing is invented.
 */
export function computeSuggestions(ctx: SuggestionContext): Suggestion[] {
  const out: Suggestion[] = [];
  const w = ctx.wedding;
  const base = `/w/${w.id}`;
  const daysToGo = w.mainDate ? daysBetween(ctx.today, w.mainDate) : undefined;

  // 1. Missed / overdue vendor categories
  if (daysToGo !== undefined) {
    for (const catId of ctx.progress.pending) {
      const cat = categoryById(catId);
      if (!cat || daysToGo > cat.leadTimeDays) continue;
      const share = ctx.bookedShareOnDate[catId];
      const shareText =
        share !== undefined && share >= 0.3 ? ` ${Math.round(share * 100)}% of ${cat.label.toLowerCase()}s in your city are already booked for your date.` : "";
      out.push({
        key: `missing:${catId}`,
        severity: daysToGo < cat.leadTimeDays * 0.5 ? "critical" : "warning",
        title: `No ${cat.label.toLowerCase()} booked, ${daysToGo} days to go`,
        body: `Most couples lock this ${cat.leadTimeDays} days out.${shareText}`,
        href: `${base}/vendors/${catId}`,
        actionLabel: "Find options",
      });
    }
  }

  // 2. Budget risks
  for (const line of ctx.budget.lines) {
    if (line.status !== "over" || line.bucket === "contingency") continue;
    const src = reallocationSource(ctx.budget.lines, line.bucket);
    out.push({
      key: `budget_over:${line.bucket}`,
      severity: line.overByPct >= 20 ? "critical" : "warning",
      title: `${line.label} is ${line.overByPct}% over plan`,
      body: src
        ? `Consider trimming scope or re-allocating from ${src.label} (₹${src.remaining.toLocaleString("en-IN")} unused).`
        : "Consider trimming scope or drawing from contingency.",
      href: `${base}/budget`,
      actionLabel: "Rebalance",
    });
  }
  if (ctx.budget.overCeiling)
    out.push({
      key: "budget_ceiling",
      severity: "critical",
      title: "Commitments exceed your budget including flexibility",
      body: `Committed ₹${ctx.budget.totals.committed.toLocaleString("en-IN")} vs ceiling ₹${ctx.budget.ceiling.toLocaleString("en-IN")}.`,
      href: `${base}/budget`,
      actionLabel: "Review budget",
    });

  // 3. Dependencies: venue booked but no caterer
  const venueBooking = ctx.bookings.find((b) => b.categoryId === "venue" && b.status !== "cancelled");
  if (venueBooking && ctx.progress.pending.includes("caterer")) {
    const venue = ctx.vendorsById.get(venueBooking.vendorId);
    const outside = (venue?.attrs as { outsideCaterer?: boolean } | undefined)?.outsideCaterer;
    out.push({
      key: "dep:venue_caterer",
      severity: "warning",
      title: "Venue booked but no caterer yet",
      body:
        outside === false
          ? `${venue?.name} does not allow outside caterers. Ask them for their in-house menu.`
          : `${venue?.name ?? "Your venue"} allows outside caterers, so you can choose freely.`,
      href: `${base}/vendors/caterer`,
      actionLabel: "Find caterers",
    });
  }

  // 4. Guest-driven: RSVPs above plan
  for (const h of ctx.headcounts) {
    const ev = ctx.events.find((e) => e.id === h.eventId);
    if (!ev || !ev.enabled) continue;
    const over = h.confirmedHeads - h.planned;
    if (h.planned > 0 && over >= Math.max(10, h.planned * 0.1))
      out.push({
        key: `rsvp_over:${ev.id}`,
        severity: "warning",
        title: `RSVPs for ${ev.name} are ${over} higher than planned`,
        body: "Confirm the caterer's headcount and check venue capacity.",
        href: `${base}/guests`,
        actionLabel: "See RSVPs",
      });
  }

  // 5. Lead SLA breaches
  for (const l of ctx.leads) {
    if (!slaBreached(l, ctx.now)) continue;
    const v = ctx.vendorsById.get(l.vendorId);
    out.push({
      key: `sla:${l.id}`,
      severity: "info",
      title: `${v?.name ?? "A vendor"} hasn't called back within 24 hours`,
      body: "We've flagged it to them. You can share your contact with an alternative meanwhile.",
      href: `${base}/vendors/${l.categoryId}`,
      actionLabel: "See alternatives",
    });
  }

  // 6. Payments awaiting approval or due soon
  const pending = ctx.paymentRequests.filter((p) => p.status === "requested" || p.status === "approved");
  if (pending.length)
    out.push({
      key: "payments_pending",
      severity: pending.some((p) => p.dueDate && p.dueDate <= ctx.today) ? "critical" : "warning",
      title: `${pending.length} payment request${pending.length > 1 ? "s" : ""} waiting for you`,
      body: `₹${pending.reduce((s, p) => s + p.amount, 0).toLocaleString("en-IN")} to approve or pay.`,
      href: `${base}/budget`,
      actionLabel: "Review",
    });

  // 7. Seasonal / date conflicts
  for (const e of ctx.events) {
    if (!e.enabled || !e.date) continue;
    for (const c of dateInsight(e.date, w.traditionIds).conflicts)
      out.push({
        key: `date:${e.id}:${c.label}`,
        severity: c.severity === "warning" ? "warning" : "info",
        title: `${e.name} falls in ${c.label}`,
        body: "Check with family whether this matters; vendor prices and availability may also be affected.",
        href: `${base}/events`,
        actionLabel: "Review dates",
      });
  }

  // 8. Opportunity
  for (const [catId, n] of Object.entries(ctx.openInBudget)) {
    if (n <= 0 || !ctx.progress.pending.includes(catId)) continue;
    const cat = categoryById(catId);
    out.push({
      key: `opp:${catId}`,
      severity: "opportunity",
      title: `${n} ${cat?.label.toLowerCase() ?? catId}${n > 1 ? "s" : ""} in your budget are free on your date`,
      body: "Verified vendors with open calendars. Share your contact and they call you back.",
      href: `${base}/vendors/${catId}`,
      actionLabel: "View",
    });
  }

  const hidden = new Set(
    ctx.states.filter((s) => s.dismissed || (s.snoozedUntil && s.snoozedUntil > ctx.now)).map((s) => s.key),
  );
  return out
    .filter((s) => !hidden.has(s.key))
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
}
