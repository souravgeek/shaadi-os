"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { cx } from "@/lib/format";
import { Icon } from "../Icon";

type Row = { row: number; guest: { name?: string; phone?: string; group?: string; side?: string; plusOnes?: number }; duplicateOf?: string; reason?: string };

export function GuestTools(p: {
  weddingId: string;
  capacity: { eventId: string; name: string; planned: number; invited: number; confirmed: number; venueCapacity?: number }[];
  pending: { id: string; name: string; people: number; addedBy?: string }[];
  myQuota?: { quota: number; used: number };
  quotas: { name: string; relation: string; quota: number; used: number }[];
  households: { name: string; people: number; link: string }[];
  segments: Record<string, number>;
  canImport: boolean;
  couple: string;
}) {
  const router = useRouter();
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<Row[] | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [showLinks, setShowLinks] = useState(false);
  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    try {
      setMsg(await fn());
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  };
  return (
    <div className="space-y-8">
      <section>
        <h2 className="font-serif text-2xl">Planned, invited and confirmed</h2>
        <p className="mt-1 text-sm text-muted">The capacity gap per event. Planned numbers drive the budget; invited and confirmed come from your list.</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="text-left text-xs text-muted"><tr><th className="py-2 font-medium">Event</th><th className="font-medium">Planned</th><th className="font-medium">Invited</th><th className="font-medium">Confirmed</th><th className="font-medium">What to do</th></tr></thead>
            <tbody className="divide-y divide-rule">
              {p.capacity.map((c) => {
                const gap = c.planned - c.invited;
                return (
                  <tr key={c.eventId}>
                    <td className="py-2">{c.name}</td>
                    <td>{c.planned}{c.venueCapacity ? <span className="text-xs text-muted"> (venue {c.venueCapacity})</span> : null}</td>
                    <td>{c.invited}</td>
                    <td>{c.confirmed}</td>
                    <td className={cx("text-xs", Math.abs(gap) > c.planned * 0.25 ? "text-warn-600" : "text-muted")}>
                      {gap > c.planned * 0.25 ? `Add guests, or lower the plan to about ${Math.ceil(c.invited * 1.05)}` : gap < -c.planned * 0.25 ? "More invited than planned: check venue and caterer" : "On track"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {p.myQuota && (
        <section className="rounded-[10px] border border-line bg-paper p-4">
          <h2 className="font-serif text-lg">Your seats</h2>
          <p className="mt-1 text-sm">You have added <strong>{p.myQuota.used}</strong> of <strong>{p.myQuota.quota}</strong> people. Anyone beyond your quota is sent to the couple for approval instead of being added silently.</p>
        </section>
      )}

      {(p.pending.length > 0 || p.quotas.length > 0) && (
        <section className="grid gap-6 md:grid-cols-2">
          {p.quotas.length > 0 && (
            <div>
              <h2 className="font-serif text-lg">Family quotas</h2>
              <ul className="mt-2 divide-y divide-rule text-sm">
                {p.quotas.map((q) => (
                  <li key={q.name} className="flex justify-between py-2"><span>{q.name} <span className="text-muted">({q.relation})</span></span><span className={cx("tnum", q.used > q.quota && "text-risk-600")}>{q.used} / {q.quota}</span></li>
                ))}
              </ul>
            </div>
          )}
          {p.pending.length > 0 && (
            <div>
              <h2 className="font-serif text-lg">Over quota: waiting for you</h2>
              <ul className="mt-2 divide-y divide-rule text-sm">
                {p.pending.map((g) => (
                  <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>{g.name} <span className="text-muted">+{g.people - 1}, added by {g.addedBy}</span></span>
                    <span className="flex gap-1">
                      <button className="btn-secondary min-h-8 py-1 text-xs" disabled={busy} onClick={() => run(async () => (await api(`/api/weddings/${p.weddingId}/guests/approve`, "POST", { guestIds: [g.id], approve: true }), `${g.name} approved`))}>Approve</button>
                      <button className="btn-ghost min-h-8 py-1 text-xs" disabled={busy} onClick={() => run(async () => (await api(`/api/weddings/${p.weddingId}/guests/approve`, "POST", { guestIds: [g.id], approve: false }), `${g.name} trimmed`))}>Trim</button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <section className="grid gap-8 md:grid-cols-2">
        {p.canImport && (
          <div>
            <h2 className="font-serif text-lg">Import guests</h2>
            <p className="mt-1 text-sm text-muted">Paste from Excel, Google Sheets or a CSV. Columns we understand: name, phone, household, side, city, plus ones, diet, stay. Duplicates (same phone, or same name in the same household) are flagged before anything is saved.</p>
            <textarea className="input mt-2 min-h-28 font-mono text-xs" placeholder={"name,phone,household,side\nNeha Arora,+91 98110 00000,Arora (Delhi),bride"} value={csv} onChange={(e) => { setCsv(e.target.value); setPreview(null); }} />
            <div className="mt-2 flex gap-2">
              <button className="btn-secondary" disabled={busy || !csv.trim()} onClick={() => run(async () => { const r = await api<{ rows: Row[] }>(`/api/weddings/${p.weddingId}/guests`, "POST", { csv, preview: true }); setPreview(r.rows); return `${r.rows.length} rows read, ${r.rows.filter((x) => x.duplicateOf).length} look like duplicates`; })}>Check</button>
              {preview && (
                <button className="btn-primary" disabled={busy} onClick={() => run(async () => { const r = await api<{ added: unknown[]; overQuota: number }>(`/api/weddings/${p.weddingId}/guests`, "POST", { csv, skipDuplicates: true }); setCsv(""); setPreview(null); return `${r.added.length} guests added${r.overQuota ? `; ${r.overQuota} people are over your quota and wait for approval` : ""}`; })}>Import, skipping duplicates</button>
              )}
            </div>
            {preview && (
              <ul className="mt-3 max-h-60 divide-y divide-rule overflow-y-auto text-sm">
                {preview.map((r) => (
                  <li key={r.row} className="flex justify-between gap-2 py-1.5">
                    <span>{r.guest.name || <em className="text-muted">row {r.row}</em>} <span className="text-xs text-muted">{r.guest.group}</span></span>
                    <span className={cx("text-xs", r.duplicateOf || r.reason ? "text-warn-600" : "text-henna-600")}>{r.reason ?? (r.duplicateOf ? `Duplicate of ${r.duplicateOf}` : "New")}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <div>
          <h2 className="font-serif text-lg">Segments</h2>
          <ul className="mt-2 grid grid-cols-2 gap-x-6 text-sm">
            {Object.entries(p.segments).map(([k, v]) => <li key={k} className="flex justify-between border-b border-rule py-1.5"><span>{k}</span><span className="tnum text-muted">{v}</span></li>)}
          </ul>
          {p.households.length > 0 && (
            <div className="mt-6">
              <h2 className="font-serif text-lg">Personal RSVP links</h2>
              <p className="mt-1 text-sm text-muted">One link per household. No login; it works on WhatsApp and asks about travel and stay. A link only shows that household.</p>
              <button className="btn-ghost mt-1 px-0" onClick={() => setShowLinks(!showLinks)}>{showLinks ? "Hide" : `Show ${p.households.length} links`}</button>
              {showLinks && (
                <ul className="mt-2 max-h-72 divide-y divide-rule overflow-y-auto text-sm">
                  {p.households.map((h) => (
                    <li key={h.name} className="flex items-center justify-between gap-2 py-1.5">
                      <span className="truncate">{h.name} <span className="text-xs text-muted">({h.people})</span></span>
                      <span className="flex shrink-0 gap-1">
                        <button className="btn-ghost min-h-8 px-2" aria-label={`Copy link for ${h.name}`} onClick={() => { navigator.clipboard?.writeText(h.link); setMsg(`Link for ${h.name} copied`); }}><Icon name="copy" size={14} /></button>
                        <a className="btn-ghost min-h-8 px-2" aria-label={`Send to ${h.name} on WhatsApp`} target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`You're invited to ${p.couple}'s wedding. Please tell us who's coming: ${h.link}`)}`}><Icon name="share" size={14} /></a>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </section>
      {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
    </div>
  );
}
