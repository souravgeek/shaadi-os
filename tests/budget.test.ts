import { describe, expect, it } from "vitest";
import { computeBudget, plannedAmount, reallocationSource, settleSides } from "@/domain/budget";
import { defaultBudgetSplit } from "@/domain/config";
import { booking, decision, paymentRequest } from "./fixtures";

const base = { totalBudget: 2_000_000, flexibilityPct: 10, budgetSplit: defaultBudgetSplit() };

describe("budget math", () => {
  it("default split sums to 100% with contingency in the 8-10% band", () => {
    const split = defaultBudgetSplit();
    expect(Object.values(split).reduce((a, b) => a + b, 0)).toBe(100);
    expect(split.contingency).toBeGreaterThanOrEqual(8);
    expect(split.contingency).toBeLessThanOrEqual(10);
  });

  it("planned = total x pct, rounded to the rupee", () => {
    expect(plannedAmount(1_234_567, 18)).toBe(222_222);
  });

  it("empty wedding: nothing committed or paid, planned equals total", () => {
    const b = computeBudget({ ...base, bookings: [], decisions: [], paymentRequests: [] });
    expect(b.totals.committed).toBe(0);
    expect(b.totals.paid).toBe(0);
    expect(b.totals.planned).toBe(2_000_000);
    expect(b.ceiling).toBe(2_200_000);
    expect(b.splitTotalPct).toBe(100);
  });

  it("platform bookings commit to the category's bucket; only paid statuses count as paid", () => {
    const bk = booking({ categoryId: "caterer", contractAmount: 500_000 });
    const b = computeBudget({
      ...base,
      bookings: [bk],
      decisions: [],
      paymentRequests: [
        paymentRequest({ bookingId: bk.id, amount: 150_000, status: "released" }),
        paymentRequest({ bookingId: bk.id, amount: 100_000, status: "paid_held" }),
        paymentRequest({ bookingId: bk.id, amount: 999_999, status: "requested" }),
        paymentRequest({ bookingId: bk.id, amount: 999_999, status: "refunded" }),
      ],
    });
    const catering = b.lines.find((l) => l.bucket === "catering")!;
    expect(catering.committed).toBe(500_000);
    expect(catering.paid).toBe(250_000);
    expect(catering.balance).toBe(250_000);
    expect(catering.planned).toBe(440_000);
    expect(catering.remaining).toBe(-60_000);
    expect(catering.status).toBe("over");
    expect(catering.overByPct).toBe(14);
  });

  it("cancelled bookings are excluded", () => {
    const b = computeBudget({ ...base, bookings: [booking({ status: "cancelled" })], decisions: [], paymentRequests: [] });
    expect(b.totals.committed).toBe(0);
  });

  it("off-platform decisions add the contract to committed; what was paid comes from the outside-payments ledger", () => {
    const b = computeBudget({
      ...base,
      bookings: [],
      decisions: [
        decision({ categoryId: "photographer", contractAmount: 120_000, advancePaid: 30_000 }),
        decision({ categoryId: "decorator", decision: "looking", contractAmount: 999_999 }),
      ],
      paymentRequests: [],
      outsidePayments: [{ id: "op1", weddingId: "w1", categoryId: "photographer", vendorName: "Studio", amount: 30_000, mode: "cash", paidOn: "2026-12-01", paidBySide: "groom", loggedBy: "x", createdAt: "2026-12-01T00:00:00Z" }],
    });
    const photo = b.lines.find((l) => l.bucket === "photography")!;
    expect(photo.committed).toBe(120_000);
    expect(photo.paid).toBe(30_000); // counted once, from the ledger, not again from advancePaid
    expect(b.totals.committed).toBe(120_000);
  });

  it("test-mode payments are shown apart and never count as real money paid", () => {
    const bk = booking({ id: "bk_t", categoryId: "venue", contractAmount: 500_000 });
    const b = computeBudget({ ...base, bookings: [bk], decisions: [], paymentRequests: [paymentRequest({ bookingId: "bk_t", amount: 150_000, status: "released", simulated: true })] });
    expect(b.totals.paid).toBe(0);
    expect(b.totals.testPaid).toBe(150_000);
    expect(b.totals.committed).toBe(500_000);
  });

  it("contingency used is the sum of over-plan amounts", () => {
    const b = computeBudget({ ...base, bookings: [booking({ categoryId: "venue", contractAmount: base.totalBudget })], decisions: [], paymentRequests: [] });
    expect(b.contingency.used).toBeGreaterThan(0);
    expect(b.contingency.usedPct).toBeGreaterThanOrEqual(100);
  });

  it("near status at >= 90% of planned; over ceiling flag", () => {
    const venuePlanned = plannedAmount(2_000_000, 18); // 360000
    const near = computeBudget({ ...base, bookings: [booking({ contractAmount: venuePlanned * 0.95 })], decisions: [], paymentRequests: [] });
    expect(near.lines.find((l) => l.bucket === "venue")!.status).toBe("near");
    const huge = computeBudget({ ...base, bookings: [booking({ contractAmount: 2_300_000 })], decisions: [], paymentRequests: [] });
    expect(huge.overCeiling).toBe(true);
    expect(huge.utilisationPct).toBe(115);
  });

  it("reallocation source is the bucket with the most headroom, never contingency", () => {
    const b = computeBudget({ ...base, bookings: [booking({ contractAmount: 500_000 })], decisions: [], paymentRequests: [] });
    const src = reallocationSource(b.lines, "venue")!;
    expect(src.bucket).toBe("catering");
  });
});

describe("two-family settlement", () => {
  it("splits 'both' payments evenly and computes the transfer", () => {
    const s = settleSides([
      { amount: 300_000, side: "bride" },
      { amount: 100_000, side: "groom" },
      { amount: 101, side: "both" },
    ]);
    expect(s.paidBride).toBe(300_050);
    expect(s.paidGroom).toBe(100_051);
    expect(s.total).toBe(400_101);
    expect(s.transfer).toEqual({ from: "groom", to: "bride", amount: 300_050 - 200_051 });
  });

  it("respects an agreed non-50/50 share", () => {
    const s = settleSides([{ amount: 600_000, side: "bride" }, { amount: 400_000, side: "groom" }], 60);
    expect(s.transfer).toBeUndefined();
  });
});
