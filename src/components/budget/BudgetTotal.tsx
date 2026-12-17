"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

export function BudgetTotal({ weddingId, amount }: { weddingId: string; amount: number }) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  return <form className="flex flex-wrap items-end gap-3" onSubmit={async e => {
    e.preventDefault();
    const totalBudget = Number(new FormData(e.currentTarget).get("total"));
    setStatus("Saving…");
    try {
      await api("/api/weddings/" + weddingId, "PATCH", { totalBudget });
      router.refresh();
      setStatus("Budget updated.");
    } catch (err) { setStatus((err as Error).message); }
  }}>
    <label><span className="label">Total budget (₹)</span><input className="input" name="total" type="number" min={100000} required defaultValue={amount} /></label>
    <button className="btn-secondary" disabled={status === "Saving…"}>Save budget</button>
    <span role="status" className="text-sm">{status}</span>
  </form>;
}
