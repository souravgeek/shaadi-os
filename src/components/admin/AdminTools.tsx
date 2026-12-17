"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FeedbackItem } from "@/domain/types";
import { api } from "@/lib/api";
import { relTime } from "@/lib/format";

const DOCS = ["GSTIN certificate matches business name", "PAN card", "Bank account in the business name", "Two photos of past weddings", "Address proof"];

export function VerifyPanel({ vendor }: { vendor: { id: string; name: string; category: string; city: string; phone: string } }) {
  const router = useRouter();
  const [checked, setChecked] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const decide = async (verified: boolean) => {
    if (!verified && !reason.trim()) return setMsg("Give a reason the vendor can act on.");
    try {
      await api(`/api/admin/vendors/${vendor.id}/verify`, "POST", { verified, reason: reason || undefined });
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  return (
    <details className="rounded-[10px] border border-line bg-paper p-4">
      <summary className="cursor-pointer"><span className="font-medium">{vendor.name}</span> <span className="text-sm text-muted">{vendor.category} · {vendor.city} · sample vendor</span></summary>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div>
          <p className="text-xs text-muted">Documents (sample vendors have placeholder files; the viewer opens real uploads once storage is connected)</p>
          <ul className="mt-2 space-y-1 text-sm">{DOCS.map((d) => <li key={d}><label className="flex items-center gap-2"><input type="checkbox" checked={checked.includes(d)} onChange={(e) => setChecked(e.target.checked ? [...checked, d] : checked.filter((x) => x !== d))} />{d}</label></li>)}</ul>
        </div>
        <div>
          <label className="block"><span className="label">Reason (shown to the vendor if rejected)</span><textarea className="input min-h-20" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. GSTIN is registered to a different business name; please re-upload" /></label>
          <div className="mt-2 flex gap-2">
            <button className="btn-primary" disabled={checked.length < DOCS.length} onClick={() => decide(true)}>Approve</button>
            <button className="btn-secondary" onClick={() => decide(false)}>Reject</button>
          </div>
          {checked.length < DOCS.length && <p className="mt-1 text-xs text-muted">Tick every document to approve.</p>}
          {msg && <p className="mt-1 text-sm text-risk-600">{msg}</p>}
        </div>
      </div>
    </details>
  );
}

export function FeedbackTriage({ items, canTriage }: { items: FeedbackItem[]; canTriage: boolean }) {
  const router = useRouter();
  const [filter, setFilter] = useState("");
  const set = async (id: string, patch: Partial<FeedbackItem>) => {
    await api(`/api/admin/feedback/${id}`, "PATCH", patch);
    router.refresh();
  };
  const list = items.filter((f) => !filter || f.type === filter || f.status === filter);
  const themes = Object.entries(items.reduce<Record<string, number>>((m, f) => ((m[f.area] = (m[f.area] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
  return (
    <section className="space-y-4">
      <p className="text-sm text-muted">Themes: {themes.map(([k, v]) => `${k} (${v})`).join(", ") || "none yet"}.{!canTriage && " Triage actions need the real admin key."}</p>
      <div className="flex flex-wrap gap-1.5">{["", "idea", "problem", "confusing", "compliment", "tradition", "new", "planned"].map((k) => <button key={k} onClick={() => setFilter(k)} className={`chip border px-3 py-1 ${filter === k ? "border-ink bg-ink text-ivory" : "border-line"}`}>{k || "All"}</button>)}</div>
      <ul className="divide-y divide-rule border-y border-rule">
        {list.map((f) => (
          <li key={f.id} className="py-3 text-sm">
            <div className="flex flex-wrap items-center gap-2"><span className="chip bg-rule">{f.type}</span><span className="text-muted">{f.area} · {relTime(f.createdAt)} · {f.route}</span>{f.public && <span className="chip bg-henna-100 text-henna-600">on ideas board · {f.votes} votes</span>}</div>
            <p className="mt-1">{f.message}</p>
            {f.contact && <p className="text-xs text-muted">Contact: {f.contact}</p>}
            {canTriage && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                <select className="min-h-8 rounded border border-line bg-paper text-xs" value={f.status} onChange={(e) => set(f.id, { status: e.target.value as FeedbackItem["status"] })}>
                  {["new", "under_review", "planned", "in_progress", "shipped", "not_now"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
                </select>
                <button className="btn-ghost min-h-8 py-1 text-xs" onClick={() => set(f.id, { public: !f.public })}>{f.public ? "Remove from ideas board" : "Publish to ideas board"}</button>
              </div>
            )}
          </li>
        ))}
        {!list.length && <li className="py-3 text-muted">No feedback yet.</li>}
      </ul>
    </section>
  );
}

export function AdminLogin() {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [err, setErr] = useState("");
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); try { await api("/api/admin/login", "POST", { key }); router.refresh(); } catch (x) { setErr((x as Error).message); } }}>
      <label><span className="label">Admin key</span><input type="password" className="input w-44" value={key} onChange={(e) => setKey(e.target.value)} /></label>
      <button className="btn-secondary">Sign in</button>
      {err && <span className="text-xs text-risk-600">{err}</span>}
    </form>
  );
}

export function AdminLogout() {
  const router = useRouter();
  return <button className="btn-secondary" onClick={async () => {
    await api("/api/admin/login", "DELETE");
    router.refresh();
  }}>End admin session</button>;
}
