import { describe, expect, it } from "vitest";
import {
  PAYMENT_TRANSITIONS,
  PaymentError,
  availableActions,
  computePayout,
  milestoneAmounts,
  transitionPayment,
} from "@/domain/payments";
import type { Actor, PaymentAction, PaymentStatus } from "@/domain/types";
import { paymentRequest } from "./fixtures";

const owner: Actor = { role: "owner", name: "Ananya" };
const primary: Actor = { role: "primary_contact", name: "Mr. Sharma" };
const vendorActor: Actor = { role: "vendor", name: "Vendor" };
const admin: Actor = { role: "admin", name: "Ops" };
const opts = { now: "2026-12-15T10:00:00Z", approvalLimit: 100_000, commissionPct: 8, transactionFeePct: 2 };

const run = (start: PaymentStatus, steps: [PaymentAction, Actor][], amount = 50_000) =>
  steps.reduce(
    (pr, [a, actor]) => transitionPayment(pr, a, actor, { ...opts, method: "upi" }),
    paymentRequest({ status: start, amount }),
  );

describe("payment state machine", () => {
  it("happy path: requested → approved → paid_held → released, with receipt and payout", () => {
    const pr = run("requested", [
      ["approve", owner],
      ["pay", owner],
      ["confirm_milestone", owner],
    ]);
    expect(pr.status).toBe("released");
    expect(pr.history.map((h) => h.to)).toEqual(["approved", "paid_held", "released"]);
    expect(pr.payment?.receiptNo).toMatch(/^RCPT-20261215-/);
    expect(pr.payout).toMatchObject({ gross: 50_000, commission: 4_000, fee: 1_000, net: 45_000 });
    expect(pr.approvedBy).toBe("Ananya");
  });

  it("dispute paths resolve to release or refund (admin only)", () => {
    const disputed = run("paid_held", [["dispute", owner]]);
    expect(disputed.status).toBe("disputed");
    expect(() => transitionPayment(disputed, "resolve_refund", owner, opts)).toThrow(PaymentError);
    expect(transitionPayment(disputed, "resolve_refund", admin, opts).status).toBe("refunded");
    expect(transitionPayment(disputed, "resolve_release", admin, opts).status).toBe("released");
  });

  it("rejects illegal transitions", () => {
    const illegal: [PaymentStatus, PaymentAction][] = [
      ["requested", "pay"],
      ["requested", "confirm_milestone"],
      ["approved", "approve"],
      ["released", "refund"],
      ["refunded", "pay"],
      ["rejected", "approve"],
      ["cancelled", "approve"],
      ["paid_held", "cancel"],
    ];
    for (const [from, action] of illegal) {
      const err = (() => {
        try {
          transitionPayment(paymentRequest({ status: from }), action, owner, { ...opts, method: "upi" });
        } catch (e) {
          return e as PaymentError;
        }
      })();
      expect(err?.code, `${from} --${action}-->`).toBe("illegal_transition");
    }
  });

  it("terminal states have no outgoing transitions", () => {
    for (const s of ["rejected", "cancelled", "released", "refunded"] as PaymentStatus[])
      expect(Object.keys(PAYMENT_TRANSITIONS[s])).toHaveLength(0);
  });

  it("enforces roles", () => {
    expect(() => transitionPayment(paymentRequest(), "approve", vendorActor, opts)).toThrow(/vendor cannot approve/);
    expect(availableActions("requested", "vendor")).toEqual(["cancel"]);
    expect(availableActions("requested", "owner").sort()).toEqual(["approve", "cancel", "reject"]);
    expect(availableActions("paid_held", "vendor").sort()).toEqual(["dispute", "refund"]);
  });

  it("primary contact can approve up to the limit; above it needs an owner", () => {
    expect(transitionPayment(paymentRequest({ amount: 100_000 }), "approve", primary, opts).status).toBe("approved");
    try {
      transitionPayment(paymentRequest({ amount: 100_001 }), "approve", primary, opts);
      expect.unreachable();
    } catch (e) {
      expect((e as PaymentError).code).toBe("over_limit");
    }
    expect(transitionPayment(paymentRequest({ amount: 5_000_000 }), "approve", owner, opts).status).toBe("approved");
  });

  it("pay requires a method", () => {
    expect(() => transitionPayment(paymentRequest({ status: "approved" }), "pay", owner, opts)).toThrow(/payment method/);
  });

  it("does not mutate its input", () => {
    const pr = paymentRequest();
    transitionPayment(pr, "approve", owner, opts);
    expect(pr.status).toBe("requested");
    expect(pr.history).toHaveLength(0);
  });

  it("milestone amounts always sum to the contract", () => {
    expect(milestoneAmounts(100_001, [30, 50, 20])).toEqual([30_000, 50_000, 20_001]);
    for (const c of [1, 99, 333_333, 1_250_000]) expect(milestoneAmounts(c, [30, 50, 20]).reduce((a, b) => a + b)).toBe(c);
  });

  it("payout rounding", () => {
    expect(computePayout(12_345, 8, 2)).toEqual({ gross: 12_345, commission: 988, fee: 247, net: 11_110 });
  });
});
