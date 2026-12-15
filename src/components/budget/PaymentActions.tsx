"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PaymentAction } from "@/domain/types";
import { api } from "@/lib/api";
import { inr } from "@/lib/format";

const LABEL: Partial<Record<PaymentAction, string>> = {
  approve: "Approve",
  reject: "Reject",
  pay: "Pay now",
  confirm_milestone: "Confirm delivered and release",
  dispute: "Raise dispute",
  cancel: "Cancel",
  refund: "Refund",
  resolve_release: "Release to vendor",
  resolve_refund: "Refund couple",
};

export function PaymentActions({ id, actions, amount, overLimit, portal }: { id: string; actions: PaymentAction[]; amount: number; overLimit?: boolean; portal?: "vendor" | "admin" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [paying, setPaying] = useState(false);
  const [method, setMethod] = useState<"upi" | "card" | "netbanking" | "emi">("upi");

  const run = async (action: PaymentAction, extra: Record<string, unknown> = {}) => {
    if (["reject", "dispute", "cancel", "refund", "resolve_release", "resolve_refund"].includes(action)) if (!confirm(`${LABEL[action]}?`)) return;
    setBusy(true);
    setErr("");
    try {
      await api(`/api/payment-requests/${id}/transition`, "POST", { action, ...extra }, portal ? { "x-portal": portal } : {});
      setPaying(false);
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!actions.length) return null;
  if (paying)
    return (
      <div className="w-full rounded-xl border border-line bg-ivory p-3 sm:w-auto">
        <div className="text-sm font-medium">Pay {inr(amount)}</div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {(["upi", "card", "netbanking", "emi"] as const).map((m) => (
            <button key={m} onClick={() => setMethod(m)} className={`chip border px-2.5 py-1 ${method === m ? "border-maroon-600 bg-maroon-50 text-maroon-700" : "border-line text-muted"}`}>
              {m === "emi" ? "EMI" : m === "upi" ? "UPI" : m === "netbanking" ? "Netbanking" : "Card"}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Demo mode: no real payment is made. In production this opens the Razorpay checkout. Funds are held until you confirm the milestone.</p>
        <div className="mt-2 flex gap-2">
          <button className="btn-primary px-3 py-1.5 text-xs" disabled={busy} onClick={() => run("pay", { method })}>
            {busy ? "Processing…" : `Pay ${inr(amount)}`}
          </button>
          <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setPaying(false)}>
            Back
          </button>
        </div>
        {err && <p className="mt-1 text-xs text-risk-600">{err}</p>}
      </div>
    );

  return (
    <div className="flex w-full flex-wrap items-center justify-end gap-1.5 sm:w-auto">
      {actions.map((a) => (
        <button
          key={a}
          disabled={busy || (a === "approve" && overLimit)}
          title={a === "approve" && overLimit ? "Above your approval limit; the bride or groom must approve" : ""}
          className={a === "approve" || a === "pay" || a === "confirm_milestone" ? "btn-primary px-3 py-1.5 text-xs" : "btn-ghost px-2 py-1.5 text-xs"}
          onClick={() => (a === "pay" ? setPaying(true) : run(a))}
        >
          {LABEL[a] ?? a}
        </button>
      ))}
      {overLimit && actions.includes("approve") && <span className="w-full text-right text-xs text-warn-600">Above your limit; the couple must approve this one.</span>}
      {err && <span className="w-full text-right text-xs text-risk-600">{err}</span>}
    </div>
  );
}
