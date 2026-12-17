"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ListingRecord, ListingStatus } from "@/domain/types";
import { api } from "@/lib/api";
import { cx, inr } from "@/lib/format";
import { Icon } from "../Icon";

type Place = { source: "google" | "osm"; id: string; name: string; address?: string; phone?: string; website?: string; distanceKm?: number; rating?: number; reviews?: number; mapsUrl?: string; lat?: number; lng?: number };
type Outcome = { provider: string; attribution: string; results: Place[]; cached?: boolean; error?: string; centre?: { lat: number; lng: number; label?: string } };

const ASK: Record<string, string[]> = {
  venue: ["Capacity for each event", "Rental and what's included", "In-house or outside caterer", "Alcohol policy and licence", "Power backup", "Parking", "Music curfew", "Rooms for family"],
  caterer: ["Per-plate price for your menu", "Jain and halal kitchens", "Staff, crockery and counters included?", "Tasting before booking", "GST and service charges"],
  default: ["Price for your dates and guests", "What's included and what's extra", "Availability on your dates", "Advance and cancellation terms"],
};

/**
 * Real businesses near the event pincode (Part C §25). Labelled "Public listing": price and
 * capacity are "ask for a quote", ratings only with their source, and nothing about the couple is
 * shared with a business that hasn't joined.
 */
export function LiveSearch({ weddingId, categoryId, categoryLabel, pincode: initialPin, area, shortlisted, canShortlist, canBook, isDemo, showMoney = true }: { weddingId: string; categoryId: string; categoryLabel: string; pincode?: string; area?: string; shortlisted: ListingRecord[]; canShortlist: boolean; canBook: boolean; isDemo: boolean; showMoney?: boolean }) {
  const router = useRouter();
  const [pin, setPin] = useState(initialPin ?? "");
  const [radius, setRadius] = useState(10);
  const [res, setRes] = useState<Outcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [own, setOwn] = useState(false);
  const [ownF, setOwnF] = useState({ name: "", phone: "", address: "", notes: "" });
  const [logFor, setLogFor] = useState<string | null>(null);
  const [quote, setQuote] = useState("");
  const shortIds = new Set(shortlisted.map((s) => s.sourceId));

  const search = async () => {
    setErr("");
    if (!/^[1-9]\d{5}$/.test(pin)) return setErr("Enter a six-digit pincode for the venue area.");
    setBusy(true);
    try {
      setRes(await api<Outcome>(`/api/weddings/${weddingId}/places?category=${categoryId}&pincode=${pin}&radius=${radius}`));
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  };
  const act = async (fn: () => Promise<unknown>) => {
    setErr("");
    try {
      await fn();
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const log = (id: string, kind: ListingStatus | "invited", extra: Record<string, unknown> = {}) => act(() => api(`/api/weddings/${weddingId}/listings/${id}`, "POST", { kind, ...extra }));
  const asks = ASK[categoryId] ?? ASK.default;

  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-serif text-2xl">Find real {categoryLabel} near your venue</h2>
        <p className="mt-1 text-sm text-muted">These businesses are real. Prices and availability come from them, so we help you ask for quotes instead of inventing numbers.{isDemo ? " (Live data in a sample wedding: try 302001 for Jaipur.)" : ""}</p>
      </div>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); search(); }}>
        <label><span className="label">Venue pincode{area ? ` (${area})` : ""}</span><input inputMode="numeric" maxLength={6} className="input w-32" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></label>
        <label><span className="label">Within</span><select className="input w-28" value={radius} onChange={(e) => setRadius(Number(e.target.value))}>{[5, 10, 25, 50].map((r) => <option key={r} value={r}>{r} km</option>)}</select></label>
        <button className="btn-primary" disabled={busy}><Icon name="search" size={14} />{busy ? "Searching…" : "Search"}</button>
        {canShortlist && <button type="button" className="btn-ghost" onClick={() => setOwn(!own)}><Icon name="plus" size={14} />Add a vendor I know</button>}
      </form>
      {err && <p className="text-sm text-risk-600" role="alert">{err}</p>}

      {own && (
        <form className="grid gap-3 rounded-[10px] border border-line bg-paper p-4 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); act(() => api(`/api/weddings/${weddingId}/listings`, "POST", { categoryId, own: ownF })).then(() => { setOwn(false); setOwnF({ name: "", phone: "", address: "", notes: "" }); }); }}>
          <label><span className="label">Name</span><input required className="input" value={ownF.name} onChange={(e) => setOwnF({ ...ownF, name: e.target.value })} /></label>
          <label><span className="label">Phone</span><input className="input" value={ownF.phone} onChange={(e) => setOwnF({ ...ownF, phone: e.target.value })} /></label>
          <label><span className="label">Address with pincode</span><input className="input" value={ownF.address} onChange={(e) => setOwnF({ ...ownF, address: e.target.value })} /></label>
          <label><span className="label">Notes</span><input className="input" value={ownF.notes} onChange={(e) => setOwnF({ ...ownF, notes: e.target.value })} /></label>
          <div className="sm:col-span-4"><button className="btn-secondary">Add to my shortlist</button></div>
        </form>
      )}

      {shortlisted.length > 0 && (
        <div>
          <h3 className="font-serif text-lg">My shortlist</h3>
          <ul className="mt-2 divide-y divide-rule border-y border-rule">
            {shortlisted.map((l) => (
              <li key={l.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{l.name}</span>
                  <span className="chip border border-line text-muted">{l.source === "manual" ? "Added by you" : l.source === "partner" ? "Taiyaari listing" : "Public listing"}</span>
                  <span className="chip bg-rule">{l.status.replace("_", " ")}</span>
                  {l.quoteAmount && showMoney && <span className="tnum text-muted">Quote {inr(l.quoteAmount)}</span>}
                  {l.invitedAt && <span className="text-xs text-muted">Invite recorded: awaiting vendor</span>}
                  <span className="ml-auto flex flex-wrap gap-1">
                    {l.phone && <a className="btn-ghost min-h-8 px-2 text-xs" href={`tel:${l.phone.replace(/\s/g, "")}`} onClick={() => log(l.id, "called")}><Icon name="phone" size={12} />Call</a>}
                    {canShortlist && <button className="btn-ghost min-h-8 px-2 text-xs" onClick={() => setLogFor(logFor === l.id ? null : l.id)}>Log</button>}
                    {canShortlist && l.source !== "manual" && l.source !== "partner" && !l.invitedAt && <button className="btn-ghost min-h-8 px-2 text-xs" onClick={() => log(l.id, "invited")}>Invite to Taiyaari</button>}
                    {canShortlist && <button className="btn-ghost min-h-8 px-2 text-xs" aria-label={`Remove ${l.name}`} onClick={() => act(() => api(`/api/weddings/${weddingId}/listings/${l.id}`, "DELETE"))}><Icon name="x" size={12} /></button>}
                  </span>
                </div>
                {l.address && <p className="text-xs text-muted">{l.address}</p>}
                <p className="mt-1 text-xs text-muted">{l.interactions.slice(-3).map((i) => `${i.kind.replace("_", " ")} by ${i.by.split(" ")[0]}${i.note ? ` (${i.note})` : ""}`).join(" · ")}</p>
                {logFor === l.id && (
                  <div className="mt-2 flex flex-wrap items-end gap-2">
                    {(["called", "messaged", "visited"] as const).map((k) => <button key={k} className="chip border border-line px-3 py-1" onClick={() => { log(l.id, k); setLogFor(null); }}>{k === "called" ? "I called them" : k === "messaged" ? "Messaged" : "Visited"}</button>)}
                    <label className="text-xs">Quote received (₹)<input type="number" min={1} className="input mt-0.5 w-32" value={quote} onChange={(e) => setQuote(e.target.value)} /></label>
                    <button className="btn-secondary min-h-9 text-xs" disabled={!quote} onClick={() => { log(l.id, "quote_received", { quoteAmount: Number(quote) }); setQuote(""); setLogFor(null); }}>Save quote</button>
                    {canBook && <button className="btn-primary min-h-9 text-xs" onClick={() => { log(l.id, "booked"); setLogFor(null); }}>We booked them</button>}
                    <button className="chip border border-line px-3 py-1" onClick={() => { log(l.id, "rejected"); setLogFor(null); }}>Not for us</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted">"Invite to Taiyaari" records your request. Nothing about you is shared until the business claims its listing and accepts our terms; outreach messages need a messaging provider and are not sent automatically in the beta.</p>
        </div>
      )}

      {res && (
        <div>
          {res.error && <p className="rounded-[6px] bg-warn-100 px-3 py-2 text-sm text-warn-600">{res.error}</p>}
          {!res.error && !res.results.length && <p className="text-sm text-muted">No {categoryLabel} found within {radius} km of {res.centre?.label ?? pin} in {res.provider === "google" ? "Google Maps" : "OpenStreetMap"}. Coverage of wedding businesses is patchy; try a wider radius or add a vendor you know.</p>}
          {res.results.length > 0 && (
            <>
              <p className="text-xs text-muted">{res.results.length} found near {res.centre?.label ?? pin}{res.cached ? " (saved search from the last 24 hours)" : ""}. Price: ask for a quote. Capacity: ask the venue.</p>
              <ul className="mt-2 grid gap-3 md:grid-cols-2">
                {res.results.map((p) => (
                  <li key={p.id} className="card flex flex-col gap-1.5">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-medium">{p.name}</h3>
                        <span className="chip border border-line text-muted">Public listing</span>
                      </div>
                      {p.distanceKm !== undefined && <span className="text-xs text-muted tnum">{p.distanceKm} km</span>}
                    </div>
                    {p.address && <p className="text-xs text-muted">{p.address}</p>}
                    {p.rating !== undefined && <p className="text-xs text-muted">{p.rating} on Google Maps, {p.reviews ?? 0} reviews</p>}
                    <details className="text-xs text-muted"><summary className="cursor-pointer">What to ask</summary><ul className="mt-1 list-disc pl-4">{asks.map((a) => <li key={a}>{a}</li>)}</ul></details>
                    <div className="mt-auto flex flex-wrap gap-1 pt-1">
                      {canShortlist && (shortIds.has(p.id) ? <span className="chip bg-henna-100 text-henna-600">Shortlisted</span> : <button className="btn-secondary min-h-8 py-1 text-xs" onClick={() => act(() => api(`/api/weddings/${weddingId}/listings`, "POST", { categoryId, place: p }))}>Shortlist</button>)}
                      {p.phone && <a className="btn-ghost min-h-8 px-2 text-xs" href={`tel:${p.phone.replace(/\s/g, "")}`}><Icon name="phone" size={12} />Call</a>}
                      {p.phone && <a className="btn-ghost min-h-8 px-2 text-xs" target="_blank" rel="noreferrer" href={`https://wa.me/${p.phone.replace(/\D/g, "").replace(/^0/, "91")}`}>WhatsApp</a>}
                      {p.website && <a className="btn-ghost min-h-8 px-2 text-xs" target="_blank" rel="noreferrer" href={p.website}>Website</a>}
                      {p.mapsUrl && <a className="btn-ghost min-h-8 px-2 text-xs" target="_blank" rel="noreferrer" href={p.mapsUrl}><Icon name="pin" size={12} />Map</a>}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          {res.attribution && <p className={cx("mt-2 text-xs text-muted")}>{res.attribution}</p>}
        </div>
      )}
    </section>
  );
}
