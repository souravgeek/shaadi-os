"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Household, NightRow } from "@/domain/stay";
import type { HotelBlock, RoomAllocation } from "@/domain/types";
import { api } from "@/lib/api";
import { cx, fmtDay, inr } from "@/lib/format";
import { Icon } from "../Icon";
import { Empty } from "../ui";

type Arrival = { name: string; household: string; people: number; arrival?: string; departure?: string; mode?: string; point?: string; city?: string };

export function StayBoard({ weddingId, grid, hotels, households, allocations, lists, arrivals, canManage, mainDate, showMoney }: { weddingId: string; grid: NightRow[]; hotels: HotelBlock[]; households: Household[]; allocations: RoomAllocation[]; lists: { hotel: HotelBlock; rows: string[]; diff: { added: string[]; removed: string[] }; cost: number }[]; arrivals: Arrival[]; canManage: boolean; mainDate?: string; showMoney: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<"rooms" | "travel">("rooms");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", rooms: "", ratePerNight: "", checkIn: "", checkOut: "", payer: "both", distanceKm: "" });
  const call = async (fn: () => Promise<string>) => {
    setBusy(true);
    try {
      setMsg(await fn());
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  };
  const move = (household: string, hotelId: string | null) => call(async () => (await api(`/api/weddings/${weddingId}/rooms`, "POST", { action: "move", household, hotelId }), `${household} ${hotelId ? `moved to ${hotels.find((h) => h.id === hotelId)?.name}` : "unassigned"}`));
  const placed = new Map(allocations.map((a) => [a.household, a]));
  const max = Math.max(1, ...grid.map((r) => Math.max(r.demand, r.supply)));
  const unplaced = households.filter((h) => !placed.has(h.key));
  const card = (h: Household) => (
    <li key={h.key} draggable={canManage} onDragStart={() => setDrag(h.key)} onDragEnd={() => setDrag(null)} className={cx("flex items-center justify-between gap-2 rounded-[6px] border border-line bg-paper px-2.5 py-1.5 text-sm", canManage && "cursor-grab")}>
      <span className="min-w-0 truncate">{h.key}<span className="ml-1 text-xs text-muted">{h.people} · {h.rooms} room{h.rooms > 1 ? "s" : ""}{h.elder ? " · elder" : ""}{h.kids ? ` · ${h.kids} kid${h.kids > 1 ? "s" : ""}` : ""}</span></span>
      {canManage && (
        <select aria-label={`Move ${h.key}`} className="min-h-8 max-w-28 rounded border border-line bg-paper text-xs" value={placed.get(h.key)?.hotelId ?? ""} onChange={(e) => move(h.key, e.target.value || null)}>
          <option value="">Unassigned</option>
          {hotels.map((x) => <option key={x.id} value={x.id}>{x.name.replace(/\s*\(.*\)/, "")}</option>)}
        </select>
      )}
    </li>
  );
  return (
    <div className="space-y-6">
      <div className="flex gap-2" role="tablist">
        {(["rooms", "travel"] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cx("min-h-10 rounded-full border px-4 text-sm", tab === t ? "border-ink bg-ink text-ivory" : "border-line")}>{t === "rooms" ? "Rooms" : "Arrivals and pickups"}</button>)}
      </div>
      {tab === "rooms" ? (
        <>
          <section>
            <h2 className="font-serif text-xl">Rooms needed, night by night</h2>
            {grid.length ? (
              <div className="mt-3 flex items-end gap-3 overflow-x-auto pb-2" role="table" aria-label="Rooms needed against rooms blocked per night">
                {grid.map((r) => (
                  <div key={r.night} role="row" className="flex min-w-20 flex-col items-center gap-1 text-xs">
                    <div className="flex h-32 items-end gap-1">
                      <div title={`${r.demand} needed`} className="w-5 rounded-t bg-maroon-600" style={{ height: `${(r.demand / max) * 100}%` }} />
                      <div title={`${r.supply} blocked`} className="w-5 rounded-t bg-line" style={{ height: `${(r.supply / max) * 100}%` }} />
                    </div>
                    <span role="cell" className="tnum">{r.demand} / {r.supply}</span>
                    <span role="cell" className="text-muted">{fmtDay(r.night)}</span>
                    {r.short > 0 && <span role="cell" className="font-semibold text-risk-600">Short {r.short}</span>}
                  </div>
                ))}
              </div>
            ) : (
              <Empty title="Nobody needs a room yet" why="When guests say they need a stay (on their RSVP link or in the guest list), demand appears here night by night." href={`/w/${weddingId}/guests`} cta="Go to guests" />
            )}
            <p className="mt-1 text-xs text-muted">Dark bar: rooms needed. Light bar: rooms blocked at hotels.</p>
          </section>

          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl">Allocation</h2>
              {canManage && hotels.length > 0 && <button className="btn-primary" disabled={busy} onClick={() => call(async () => { const r = await api<{ placed: number; unplaced: string[] }>(`/api/weddings/${weddingId}/rooms`, "POST", { action: "auto" }); return `${r.placed} households placed${r.unplaced.length ? `; ${r.unplaced.length} still need rooms` : ""}. Elders and families with children went first; households stay together.`; })}><Icon name="wand" size={14} />Auto-allocate</button>}
            </div>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <div onDragOver={(e) => e.preventDefault()} onDrop={() => drag && move(drag, null)} className="rounded-[10px] border border-dashed border-line p-3">
                <h3 className="text-sm font-semibold">Waiting for a room ({unplaced.length})</h3>
                <ul className="mt-2 space-y-1.5">{unplaced.map(card)}</ul>
              </div>
              {hotels.map((h) => {
                const mine = households.filter((x) => placed.get(x.key)?.hotelId === h.id);
                const used = mine.reduce((s, x) => s + x.rooms, 0);
                return (
                  <div key={h.id} onDragOver={(e) => e.preventDefault()} onDrop={() => drag && move(drag, h.id)} className={cx("rounded-[10px] border p-3", drag ? "border-maroon-500" : "border-line")}>
                    <h3 className="text-sm font-semibold">{h.name}</h3>
                    <p className="text-xs text-muted">{h.roomType} · {used}/{h.rooms} rooms{showMoney ? ` · ${inr(h.ratePerNight)} a night` : ""} · paid by {h.payer === "self" ? "guests" : `${h.payer} side`}{h.releaseDate ? ` · unused rooms release ${fmtDay(h.releaseDate)}` : ""}</p>
                    <ul className="mt-2 space-y-1.5">{mine.map(card)}</ul>
                  </div>
                );
              })}
            </div>
          </section>

          {lists.length > 0 && (
            <section>
              <h2 className="font-serif text-xl">Rooming lists for the hotels</h2>
              {lists.map((l) => (
                <div key={l.hotel.id} className="mt-3 border-t border-rule pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{l.hotel.name} {showMoney && <span className="text-sm text-muted">· estimated {inr(l.cost)}</span>}</span>
                    <span className="flex gap-2">
                      <a className="btn-secondary min-h-9" href={`/api/weddings/${weddingId}/hotels/${l.hotel.id}`}><Icon name="download" size={14} />CSV</a>
                      {canManage && <button className="btn-ghost min-h-9" disabled={busy} onClick={() => call(async () => (await api(`/api/weddings/${weddingId}/hotels/${l.hotel.id}`, "POST", {}), "Marked as sent; later changes will show here"))}>Mark as sent</button>}
                    </span>
                  </div>
                  {l.hotel.lastSent ? (
                    l.diff.added.length || l.diff.removed.length ? (
                      <div className="mt-2 text-sm">
                        <p className="text-warn-600">Changed since you last sent it ({new Date(l.hotel.lastSent.at).toLocaleDateString("en-IN")}):</p>
                        <ul className="mt-1 text-xs">{l.diff.added.map((r) => <li key={r} className="text-henna-600">+ {r}</li>)}{l.diff.removed.map((r) => <li key={r} className="text-risk-600 line-through">− {r}</li>)}</ul>
                      </div>
                    ) : <p className="mt-1 text-xs text-muted">No changes since you last sent it.</p>
                  ) : <p className="mt-1 text-xs text-muted">{l.rows.length} households. Not sent to the hotel yet.</p>}
                </div>
              ))}
            </section>
          )}

          {canManage && (
            <section>
              <h2 className="font-serif text-xl">Add a hotel block</h2>
              <form className="mt-3 grid gap-3 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); call(async () => { await api(`/api/weddings/${weddingId}/hotels`, "POST", { ...form, rooms: Number(form.rooms), ratePerNight: Number(form.ratePerNight), distanceKm: form.distanceKm ? Number(form.distanceKm) : undefined, checkIn: form.checkIn || undefined, checkOut: form.checkOut || undefined }); setForm({ name: "", rooms: "", ratePerNight: "", checkIn: "", checkOut: "", payer: "both", distanceKm: "" }); return "Hotel added"; }); }}>
                <label className="sm:col-span-2"><span className="label">Hotel name</span><input required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
                <label><span className="label">Rooms blocked</span><input required type="number" min={1} className="input" value={form.rooms} onChange={(e) => setForm({ ...form, rooms: e.target.value })} /></label>
                <label><span className="label">Rate a night (₹)</span><input type="number" min={0} className="input" value={form.ratePerNight} onChange={(e) => setForm({ ...form, ratePerNight: e.target.value })} /></label>
                <label><span className="label">Check-in</span><input type="date" className="input" placeholder={mainDate} value={form.checkIn} onChange={(e) => setForm({ ...form, checkIn: e.target.value })} /></label>
                <label><span className="label">Check-out</span><input type="date" className="input" value={form.checkOut} onChange={(e) => setForm({ ...form, checkOut: e.target.value })} /></label>
                <label><span className="label">Who pays</span><select className="input" value={form.payer} onChange={(e) => setForm({ ...form, payer: e.target.value })}><option value="bride">Bride's family</option><option value="groom">Groom's family</option><option value="both">Shared</option><option value="self">Guests pay</option></select></label>
                <label><span className="label">Distance to venue (km)</span><input type="number" min={0} step="0.1" className="input" value={form.distanceKm} onChange={(e) => setForm({ ...form, distanceKm: e.target.value })} /></label>
                <div className="sm:col-span-4"><button className="btn-secondary" disabled={busy}>Add hotel</button></div>
              </form>
            </section>
          )}
        </>
      ) : (
        <section>
          <h2 className="font-serif text-xl">Arrivals and departures</h2>
          {arrivals.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="text-left text-xs text-muted"><tr><th className="py-2 font-medium">Arriving</th><th className="font-medium">Guest</th><th className="font-medium">People</th><th className="font-medium">From</th><th className="font-medium">By</th><th className="font-medium">Pickup point</th><th className="font-medium">Leaving</th></tr></thead>
                <tbody className="divide-y divide-rule">
                  {arrivals.map((a, i) => (
                    <tr key={i}><td className="py-1.5">{fmtDay(a.arrival)}</td><td>{a.name}</td><td className="tnum">{a.people}</td><td>{a.city}</td><td>{a.mode ?? "—"}</td><td>{a.point ?? "—"}</td><td>{fmtDay(a.departure)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No travel details yet" why="Guests add arrival dates and how they're travelling on their RSVP link. The pickup roster builds itself from those answers." href={`/w/${weddingId}/guests`} cta="Send RSVP links" />
          )}
          <p className="mt-2 text-xs text-muted">Pickup driver assignments and WhatsApp messages to guests need a messaging provider; they're designed but not switched on in the beta.</p>
        </section>
      )}
      {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
    </div>
  );
}
