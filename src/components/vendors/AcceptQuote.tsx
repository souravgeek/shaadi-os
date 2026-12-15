"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { inr } from "@/lib/format";

export function AcceptQuote({ quoteId, vendorName, total }: { quoteId: string; vendorName: string; total: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState("both");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!open)
    return (
      <button className="btn-primary mt-2 px-3 py-1.5 text-xs" onClick={() => setOpen(true)}>
        Accept and book
      </button>
    );
  return (
    <div className="mt-2 rounded-lg border border-maroon-100 bg-paper p-3">
      <p className="text-sm">
        Book <b>{vendorName}</b> for <b>{inr(total)}</b>. Payment schedule: 30% booking advance now, 50% one month before, 20% after delivery. Every payment is held until you confirm the milestone.
      </p>
      <label className="mt-2 flex items-center gap-2 text-sm">
        <span className="text-muted">Which family pays?</span>
        <select className="input w-auto py-1" value={side} onChange={(e) => setSide(e.target.value)}>
          <option value="both">Shared</option>
          <option value="bride">Bride&apos;s side</option>
          <option value="groom">Groom&apos;s side</option>
        </select>
      </label>
      {err && <p className="mt-1 text-xs text-risk-600">{err}</p>}
      <div className="mt-2 flex gap-2">
        <button
          className="btn-primary px-3 py-1.5 text-xs"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api(`/api/quotes/${quoteId}/accept`, "POST", { paidBySide: side });
              router.refresh();
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          Confirm booking
        </button>
        <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
