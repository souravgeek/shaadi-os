"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { inr } from "@/lib/format";

/** Bargaining is part of the culture: propose an all-in total; the vendor replies with a new version. */
export function CounterOffer({ quoteId, total }: { quoteId: string; total: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(Math.round(total * 0.9)));
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  if (!open) return <button className="btn-ghost mt-1 min-h-9 px-0 text-sm" onClick={() => setOpen(true)}>Counter-offer</button>;
  return (
    <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={async (e) => {
      e.preventDefault();
      try {
        await api(`/api/quotes/${quoteId}/counter`, "POST", { amount: Number(amount), note });
        setOpen(false);
        router.refresh();
      } catch (x) {
        setErr((x as Error).message);
      }
    }}>
      <label><span className="label">Your all-in total (quote is {inr(total)})</span><input type="number" min={1} className="input w-40" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <label className="min-w-48 flex-1"><span className="label">Note (optional)</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Include the live chaat counter" /></label>
      <button className="btn-secondary">Send counter-offer</button>
      <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
      {err && <p className="w-full text-sm text-risk-600">{err}</p>}
    </form>
  );
}
