import type { Actor, ActorRole, PaymentAction, PaymentRequest, PaymentStatus } from "./types";

/** Legal transitions. Anything not listed is rejected. See docs/01-data-model.md. */
export const PAYMENT_TRANSITIONS: Record<PaymentStatus, Partial<Record<PaymentAction, PaymentStatus>>> = {
  requested: { approve: "approved", reject: "rejected", cancel: "cancelled" },
  approved: { pay: "paid_held", cancel: "cancelled" },
  paid_held: { confirm_milestone: "released", dispute: "disputed", refund: "refunded" },
  disputed: { resolve_release: "released", resolve_refund: "refunded" },
  rejected: {},
  cancelled: {},
  released: {},
  refunded: {},
};

/** Who may perform each action. */
export const ACTION_ROLES: Record<PaymentAction, ActorRole[]> = {
  approve: ["owner", "primary_contact"],
  reject: ["owner", "primary_contact"],
  cancel: ["vendor", "owner"],
  pay: ["owner", "primary_contact"],
  confirm_milestone: ["owner", "primary_contact"],
  dispute: ["owner", "primary_contact", "vendor"],
  refund: ["vendor", "admin"],
  resolve_release: ["admin"],
  resolve_refund: ["admin"],
};

export const TERMINAL: PaymentStatus[] = ["rejected", "cancelled", "released", "refunded"];

export class PaymentError extends Error {
  constructor(
    public code: "illegal_transition" | "forbidden" | "over_limit" | "missing_method",
    message: string,
  ) {
    super(message);
  }
}

export interface TransitionOptions {
  now: string;
  approvalLimit: number;
  commissionPct: number;
  transactionFeePct: number;
  method?: "upi" | "card" | "netbanking" | "emi";
  gatewayRef?: string;
  note?: string;
}

export function availableActions(status: PaymentStatus, role: ActorRole): PaymentAction[] {
  return (Object.keys(PAYMENT_TRANSITIONS[status]) as PaymentAction[]).filter((a) => ACTION_ROLES[a].includes(role));
}

export function computePayout(gross: number, commissionPct: number, feePct: number) {
  const commission = Math.round((gross * commissionPct) / 100);
  const fee = Math.round((gross * feePct) / 100);
  return { gross, commission, fee, net: gross - commission - fee };
}

/** Pure state transition. Returns a new PaymentRequest; never mutates the input. */
export function transitionPayment(
  pr: PaymentRequest,
  action: PaymentAction,
  actor: Actor,
  opts: TransitionOptions,
): PaymentRequest {
  const to = PAYMENT_TRANSITIONS[pr.status][action];
  if (!to) throw new PaymentError("illegal_transition", `Cannot ${action} a payment that is ${pr.status}`);
  if (!ACTION_ROLES[action].includes(actor.role))
    throw new PaymentError("forbidden", `${actor.role} cannot ${action} a payment`);
  if (action === "approve" && actor.role === "primary_contact" && pr.amount > opts.approvalLimit)
    throw new PaymentError(
      "over_limit",
      `Amount ₹${pr.amount.toLocaleString("en-IN")} is above the primary contact's limit of ₹${opts.approvalLimit.toLocaleString("en-IN")}; an owner must approve`,
    );
  if (action === "pay" && !opts.method) throw new PaymentError("missing_method", "Choose a payment method");

  const next: PaymentRequest = {
    ...pr,
    status: to,
    history: [...pr.history, { from: pr.status, to, by: `${actor.role}:${actor.name}`, at: opts.now, note: opts.note }],
  };
  if (action === "approve") next.approvedBy = actor.name;
  if (action === "pay") {
    next.payment = {
      method: opts.method!,
      gatewayRef: opts.gatewayRef ?? `demo_${pr.id}`,
      amount: pr.amount,
      paidAt: opts.now,
      receiptNo: `RCPT-${opts.now.slice(0, 10).replace(/-/g, "")}-${pr.id.slice(-6).toUpperCase()}`,
    };
  }
  if (to === "released") {
    next.payout = { ...computePayout(pr.amount, opts.commissionPct, opts.transactionFeePct), releasedAt: opts.now };
  }
  return next;
}

/** Default milestone schedule amounts; rounding remainder goes to the last milestone. */
export function milestoneAmounts(contract: number, pcts: number[]): number[] {
  const amounts = pcts.map((p) => Math.floor((contract * p) / 100));
  const diff = contract - amounts.reduce((s, a) => s + a, 0);
  amounts[amounts.length - 1] += diff;
  return amounts;
}
