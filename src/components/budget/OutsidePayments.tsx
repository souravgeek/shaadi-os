"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { OutsidePayment } from "@/domain/types";
import { api } from "@/lib/api";
import { fmtDate, inr } from "@/lib/format";
import { Icon } from "../Icon";

/** "Log a payment I made outside" (Part C §24): real cash, UPI and bank payments, kept apart from test money. */
export function OutsidePayments({ weddingId, items, categories, canLog }: { weddingId: string; items: OutsidePayment[]; categories: { id: string; label: string }[]; canLog: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  const [f, setF] = useState({ vendorName: "", amount: "", mode: "cash", categoryId: "", paidBySide: "bride", paidOn: "", receiptRef: "", note: "" });
  const total = items.reduce((s, p) => s + p.amount, 0);
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-serif text-xl">Payments made outside</h2>
          <p className="text-sm text-muted">Real money: cash, UPI and bank transfers. Total {inr(total)}.</p>
        </div>
        {canLog && <button className="btn-secondary" onClick={() => setOpen(!open)}><Icon name="plus" size={14} />Log a payment I made outside</button>}
      </div>
      {open && (
        <form className="mt-3 grid gap-3 rounded-[10px] border border-line bg-paper p-4 sm:grid-cols-4" onSubmit={async (e) => {
          e.preventDefault();
          setErr("");
          try {
            await api(`/api/weddings/${weddingId}/outside-payments`, "POST", { ...f, amount: Number(f.amount), categoryId: f.categoryId || undefined, paidOn: f.paidOn || undefined });
            setOpen(false);
            setF({ vendorName: "", amount: "", mode: "cash", categoryId: "", paidBySide: "bride", paidOn: "", receiptRef: "", note: "" });
            router.refresh();
          } catch (x) {
            setErr((x as Error).message);
          }
        }}>
          <label className="sm:col-span-2"><span className="label">Paid to</span><input required className="input" value={f.vendorName} onChange={(e) => setF({ ...f, vendorName: e.target.value })} /></label>
          <label><span className="label">Amount (₹)</span><input required type="number" min={1} className="input" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
          <label><span className="label">How</span><select className="input" value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank transfer</option><option value="cheque">Cheque</option></select></label>
          <label><span className="label">For</span><select className="input" value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}><option value="">Other</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
          <label><span className="label">Paid by</span><select className="input" value={f.paidBySide} onChange={(e) => setF({ ...f, paidBySide: e.target.value })}><option value="bride">Bride's family</option><option value="groom">Groom's family</option><option value="both">Shared / couple</option></select></label>
          <label><span className="label">Date</span><input type="date" className="input" value={f.paidOn} onChange={(e) => setF({ ...f, paidOn: e.target.value })} /></label>
          <label><span className="label">Receipt or UTR number</span><input className="input" value={f.receiptRef} onChange={(e) => setF({ ...f, receiptRef: e.target.value })} /></label>
          <label className="sm:col-span-4"><span className="label">Note</span><input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
          {err && <p className="text-sm text-risk-600 sm:col-span-4" role="alert">{err}</p>}
          <div className="sm:col-span-4"><button className="btn-primary">Save payment</button> <span className="ml-2 text-xs text-muted">Photo of the receipt: upload storage is not connected in the beta, so add the receipt number instead.</span></div>
        </form>
      )}
      <ul className="mt-3 divide-y divide-rule text-sm">
        {items.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 py-2">
            <span className="min-w-0 flex-1">{p.vendorName}<span className="block text-xs text-muted">{p.mode.toUpperCase()} · {fmtDate(p.paidOn)} · {p.paidBySide === "both" ? "shared" : `${p.paidBySide}'s side`} · logged by {p.loggedBy}{p.receiptRef ? ` · ${p.receiptRef}` : ""}</span></span>
            {p.vendorConfirmed ? <span className="chip bg-henna-100 text-henna-600"><Icon name="check" size={12} />Vendor confirmed</span> : canLog && <button className="btn-ghost min-h-8 py-1 text-xs" onClick={async () => { await api(`/api/weddings/${weddingId}/outside-payments/${p.id}`, "PATCH"); router.refresh(); }}>Mark vendor confirmed</button>}
            <span className="w-28 text-right tnum">{inr(p.amount)}</span>
          </li>
        ))}
        {!items.length && <li className="py-3 text-muted">Nothing logged yet. Most wedding payments are in cash; log them here so the budget and the family settlement stay right.</li>}
      </ul>
    </section>
  );
}
