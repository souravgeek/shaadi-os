"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { QuoteLine } from "@/domain/types";
import { quoteTotals } from "@/domain/vendors";
import { api } from "@/lib/api";
import { inr } from "@/lib/format";

export function QuoteBuilder({ leadId, initial }: { leadId: string; initial: QuoteLine[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<QuoteLine[]>(initial);
  const [gstPct, setGst] = useState(18);
  const [err, setErr] = useState("");
  const t = quoteTotals({ items, gstPct });
  if (!open)
    return (
      <button className="btn-secondary mt-3 px-3 py-1.5 text-xs" onClick={() => setOpen(true)}>
        Send a quote
      </button>
    );
  const upd = (i: number, p: Partial<QuoteLine>) => setItems(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <div className="mt-3 rounded-xl border border-line bg-ivory p-3">
      <div className="text-sm font-medium">Quote builder</div>
      <table className="mt-2 w-full text-sm">
        <thead className="text-left text-xs text-muted">
          <tr>
            <th>Item</th>
            <th className="w-20">Qty</th>
            <th className="w-28">Unit price</th>
            <th className="w-24 text-right">Amount</th>
            <th className="w-6" />
          </tr>
        </thead>
        <tbody>
          {items.map((it, i) => (
            <tr key={i}>
              <td className="py-1 pr-2">
                <input className="input py-1" value={it.label} onChange={(e) => upd(i, { label: e.target.value })} aria-label="Item" />
              </td>
              <td className="pr-2">
                <input type="number" className="input py-1" value={it.qty} onChange={(e) => upd(i, { qty: Number(e.target.value) })} aria-label="Quantity" />
              </td>
              <td className="pr-2">
                <input type="number" className="input py-1" value={it.unitPrice} onChange={(e) => upd(i, { unitPrice: Number(e.target.value) })} aria-label="Unit price" />
              </td>
              <td className="text-right">{inr(it.qty * it.unitPrice)}</td>
              <td>
                <button className="text-muted hover:text-risk-600" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label="Remove line">
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="btn-ghost mt-1 px-2 py-1 text-xs" onClick={() => setItems([...items, { label: "", qty: 1, unitPrice: 0 }])}>
        + Line item
      </button>
      <div className="mt-2 flex flex-wrap items-center justify-end gap-4 text-sm">
        <span>Subtotal {inr(t.subtotal)}</span>
        <label className="flex items-center gap-1">
          GST <input type="number" className="input w-16 py-1" value={gstPct} onChange={(e) => setGst(Number(e.target.value))} />%
        </label>
        <span>GST {inr(t.gst)}</span>
        <b>Total {inr(t.total)}</b>
      </div>
      {err && <p className="text-xs text-risk-600">{err}</p>}
      <div className="mt-2 flex justify-end gap-2">
        <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setOpen(false)}>
          Cancel
        </button>
        <button
          className="btn-primary px-3 py-1.5 text-xs"
          onClick={async () => {
            try {
              await api("/api/quotes", "POST", { leadId, items, gstPct, by: "vendor" });
              setOpen(false);
              router.refresh();
            } catch (e) {
              setErr((e as Error).message);
            }
          }}
        >
          Send quote to couple
        </button>
      </div>
    </div>
  );
}
