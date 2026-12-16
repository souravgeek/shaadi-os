"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FinalizedVendorRecord, Milestone } from "@/domain/types";
import { api } from "@/lib/api";
import { cx, fmtDate, inr } from "@/lib/format";

/**
 * Layer 1 of every category page (brief §6.2): "Have you already finalized this?"
 * Off-platform vendors count toward progress and budget too.
 */
export function DecisionBar({
  weddingId,
  categoryId,
  decision,
  booking,
}: {
  weddingId: string;
  categoryId: string;
  decision?: FinalizedVendorRecord;
  booking?: { vendorName: string; contractAmount: number; milestones: Milestone[] };
}) {
  const router = useRouter();
  const [choice, setChoice] = useState(decision?.decision ?? (booking ? "yes" : undefined));
  const [form, setForm] = useState({
    vendorName: decision?.vendorName ?? "",
    contact: decision?.contact ?? "",
    contractAmount: decision?.contractAmount ?? "",
    advancePaid: decision?.advancePaid ?? "",
    paidBySide: decision?.paidBySide ?? "both",
    nextPaymentDate: decision?.paymentDates?.[0] ?? "",
  });
  const [saving, setSaving] = useState(false);

  async function save(d: string, extra = {}) {
    setSaving(true);
    await api(`/api/weddings/${weddingId}/decisions/${categoryId}`, "PUT", { decision: d, ...extra });
    setSaving(false);
    router.refresh();
  }

  if (booking)
    return (
      <section className="card border-henna-600/30 bg-henna-100/40">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-henna-600">Locked:</span>
          <span className="font-medium">Booked through Shaadi OS: {booking.vendorName}</span>
          <span className="ml-auto font-serif text-lg font-semibold">{inr(booking.contractAmount)}</span>
        </div>
        <ul className="mt-2 flex flex-wrap gap-2 text-xs text-muted">
          {booking.milestones.map((m) => (
            <li key={m.label} className="rounded-full bg-paper px-2 py-0.5">
              {m.label} ({m.pct}%) · {fmtDate(m.dueDate)}
            </li>
          ))}
        </ul>
      </section>
    );

  const opts = [
    ["yes", "Yes, finalized"],
    ["looking", "Still looking"],
    ["no", "Not yet"],
    ["not_needed", "Don't need this"],
  ] as const;

  return (
    <section className="card">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Have you already finalized this?</span>
        <div className="flex flex-wrap gap-1.5">
          {opts.map(([v, l]) => (
            <button
              key={v}
              disabled={saving}
              onClick={() => {
                setChoice(v);
                if (v !== "yes") save(v);
              }}
              className={cx("rounded-full border px-3 py-1 text-sm", choice === v ? "border-maroon-600 bg-maroon-600 text-white" : "border-line hover:border-maroon-500")}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      {choice === "yes" && (
        <form
          className="mt-4 grid gap-3 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            save("yes", { ...form, paymentDates: form.nextPaymentDate ? [form.nextPaymentDate] : [] });
          }}
        >
          <label>
            <span className="label">Vendor name</span>
            <input required className="input" value={form.vendorName} onChange={(e) => setForm({ ...form, vendorName: e.target.value })} />
          </label>
          <label>
            <span className="label">Contact</span>
            <input className="input" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
          </label>
          <label>
            <span className="label">Contract amount (₹)</span>
            <input type="number" className="input" value={form.contractAmount} onChange={(e) => setForm({ ...form, contractAmount: e.target.value })} />
          </label>
          <label>
            <span className="label">Advance paid (₹)</span>
            <input type="number" className="input" value={form.advancePaid} onChange={(e) => setForm({ ...form, advancePaid: e.target.value })} />
          </label>
          <label>
            <span className="label">Next payment date</span>
            <input type="date" className="input" value={form.nextPaymentDate} onChange={(e) => setForm({ ...form, nextPaymentDate: e.target.value })} />
          </label>
          <label>
            <span className="label">Paid by</span>
            <select className="input" value={form.paidBySide} onChange={(e) => setForm({ ...form, paidBySide: e.target.value as "both" })}>
              <option value="both">Shared</option>
              <option value="bride">Bride&apos;s side</option>
              <option value="groom">Groom&apos;s side</option>
            </select>
          </label>
          <div className="flex items-center gap-3 sm:col-span-3">
            <button className="btn-primary" disabled={saving}>
              Save
            </button>
            {decision?.contractAmount !== undefined && (
              <span className="text-xs text-muted">
                Balance {inr((decision.contractAmount ?? 0) - (decision.advancePaid ?? 0))} · added to your budget tracker
              </span>
            )}
            <span className="ml-auto text-xs text-muted">Contract and receipt uploads go to Documents (coming soon).</span>
          </div>
        </form>
      )}
    </section>
  );
}
