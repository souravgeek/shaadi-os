"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PaymentAction } from "@/domain/types";
import { api } from "@/lib/api";
import { cx, inr } from "@/lib/format";

const LABEL: Partial<Record<PaymentAction, string>> = {
  approve: "Approve",
  reject: "Reject",
  pay: "Pay (test)",
  confirm_milestone: "Confirm delivered and release",
  dispute: "Raise a dispute",
  cancel: "Cancel",
  refund: "Refund",
  resolve_release: "Release to vendor",
  resolve_refund: "Refund the couple",
};

/**
 * Payment buttons. "Pay" opens the test checkout (Part C §24): UPI, card or netbanking tabs with a
 * Succeed / Fail switch and an optional delay. It never shows real card or UPI fields.
 */
export function PaymentActions({ id, actions, amount, portal, stillNeeded }: { id: string; actions: PaymentAction[]; amount: number; portal?: "vendor" | "admin"; stillNeeded?: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [paying, setPaying] = useState(false);
  const [method, setMethod] = useState<"upi" | "card" | "netbanking">("upi");
  const [outcome, setOutcome] = useState<"succeed" | "fail">("succeed");
  const [delay, setDelay] = useState(false);

  const run = async (action: PaymentAction, extra: Record<string, unknown> = {}) => {
    if (["reject", "dispute", "cancel", "refund", "resolve_release", "resolve_refund"].includes(action) && !confirm(`${LABEL[action]}?`)) return;
    setBusy(true);
    setErr("");
    try {
      if (delay && action === "pay") await new Promise((r) => setTimeout(r, 2500));
      await api(`/api/payment-requests/${id}/transition`, "POST", { action, ...extra }, portal ? { "x-portal": portal } : {});
      if (action === "pay" && extra.outcome === "fail") setErr("Test payment failed. Nothing was charged. Try again.");
      else setPaying(false);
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
      <div className="w-full rounded-[10px] border border-warn-600/30 bg-paper p-4 sm:w-96" role="dialog" aria-label="Test checkout">
        <div className="flex items-center justify-between">
          <div className="font-medium">Test checkout · {inr(amount)}</div>
          <span className="chip bg-warn-100 text-warn-600">TEST</span>
        </div>
        <div className="mt-3 flex gap-1" role="tablist">
          {(["upi", "card", "netbanking"] as const).map((m) => (
            <button key={m} role="tab" aria-selected={method === m} onClick={() => setMethod(m)} className={cx("min-h-9 flex-1 rounded-[6px] border text-sm", method === m ? "border-ink bg-ink text-ivory" : "border-line")}>
              {m === "upi" ? "UPI" : m === "card" ? "Card" : "Netbanking"}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">No real {method === "upi" ? "UPI ID" : method === "card" ? "card number" : "bank login"} is asked for or stored. This simulates the payment so you can see the whole journey.</p>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted">Result:</span>
          {(["succeed", "fail"] as const).map((o) => (
            <label key={o} className="flex items-center gap-1"><input type="radio" name={`o-${id}`} checked={outcome === o} onChange={() => setOutcome(o)} />{o === "succeed" ? "Succeed" : "Fail"}</label>
          ))}
          <label className="flex items-center gap-1"><input type="checkbox" checked={delay} onChange={(e) => setDelay(e.target.checked)} />Slow network</label>
        </div>
        <div className="mt-3 flex gap-2">
          <button className="btn-primary" disabled={busy} onClick={() => run("pay", { method, outcome })}>{busy ? "Processing…" : `Pay ${inr(amount)} (test)`}</button>
          <button className="btn-ghost" onClick={() => setPaying(false)}>Back</button>
        </div>
        {err && <p className="mt-2 text-sm text-risk-600" role="alert">{err}</p>}
      </div>
    );

  return (
    <div className="flex w-full flex-wrap items-center justify-end gap-1.5 sm:w-auto">
      {actions.map((a) => (
        <button key={a} disabled={busy} className={a === "approve" || a === "pay" || a === "confirm_milestone" ? "btn-primary min-h-9 py-1.5 text-sm" : "btn-ghost min-h-9 py-1.5 text-sm"} onClick={() => (a === "pay" ? setPaying(true) : run(a))}>
          {LABEL[a] ?? a}
        </button>
      ))}
      {stillNeeded && <span className="w-full text-right text-xs text-warn-600">{stillNeeded}.</span>}
      {err && <span className="w-full text-right text-xs text-risk-600" role="alert">{err}</span>}
    </div>
  );
}
