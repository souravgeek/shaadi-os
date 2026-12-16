"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Vendor, VendorCategory } from "@/domain/types";
import { PRICE_UNIT_LABEL } from "@/domain/vendors";
import { api } from "@/lib/api";
import { cx, inr, inrShort } from "@/lib/format";
import { Chip, Stars } from "@/components/ui";
import { titleCity } from "@/lib/format";

type V = Vendor & { estimate: { min: number; max: number; note: string } };
type Result = { vendors: V[]; cityFallback: boolean; total: number };
type Ev = { id: string; name: string; date?: string; guests: number };
type Ct = { id: string; name: string; isPrimary: boolean; relation: string };

export function VendorDiscovery(props: {
  weddingId: string;
  category: VendorCategory;
  city?: string;
  mainDate?: string;
  guests: number;
  planned: number;
  initial: Result;
  events: Ev[];
  contacts: Ct[];
  defaultContactId?: string;
  openLeadVendorIds: string[];
  tradition?: string;
  defaultFood?: string;
}) {
  const { category, planned } = props;
  const [f, setF] = useState({ maxPrice: "", minRating: "", style: "", onDate: !!props.mainDate, verifiedOnly: false, sort: "relevance", food: props.defaultFood ?? "", q: "" });
  const [res, setRes] = useState<Result>(props.initial);
  const [loading, setLoading] = useState(false);
  const [compare, setCompare] = useState<string[]>([]);
  const [leadFor, setLeadFor] = useState<V | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [first, setFirst] = useState(true);

  useEffect(() => {
    if (first) {
      setFirst(false);
      if (!props.mainDate) return;
    }
    const p = new URLSearchParams({ category: category.id, guests: String(props.guests), budget: String(planned), sort: f.sort });
    if (props.city) p.set("city", props.city);
    if (f.maxPrice) p.set("maxPrice", f.maxPrice);
    if (f.minRating) p.set("minRating", f.minRating);
    if (f.style) p.set("style", f.style);
    if (f.onDate && props.mainDate) p.set("date", props.mainDate);
    if (f.verifiedOnly) p.set("verifiedOnly", "1");
    if (f.food) p.set("food", f.food);
    if (f.q) p.set("q", f.q);
    if (props.tradition) p.set("tradition", props.tradition);
    setLoading(true);
    const t = setTimeout(() => api<Result>(`/api/vendors?${p}`).then(setRes).finally(() => setLoading(false)), 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, category.id]);

  const compared = res.vendors.filter((v) => compare.includes(v.id));

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-serif text-lg font-semibold">Find a {category.label.toLowerCase()}</h2>
          <p className="text-sm text-muted">
            {loading ? "Searching…" : `${res.total} matches`} for {props.guests} guests{props.city && ` in ${props.city}`}. Prices are all-in estimates including GST.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="card grid grid-cols-2 gap-2 p-3 sm:grid-cols-4 lg:grid-cols-7 sm:p-3">
        <input className="input col-span-2 py-1.5" placeholder="Search by name" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} aria-label="Search vendors" />
        <select className="input py-1.5" value={f.maxPrice} onChange={(e) => setF({ ...f, maxPrice: e.target.value })} aria-label="Max price">
          <option value="">Any price</option>
          <option value={String(planned)}>Within my budget ({inrShort(planned)})</option>
          <option value={String(Math.round(planned * 1.2))}>Up to +20%</option>
        </select>
        <select className="input py-1.5" value={f.minRating} onChange={(e) => setF({ ...f, minRating: e.target.value })} aria-label="Minimum rating">
          <option value="">Any rating</option>
          <option value="4">4.0+</option>
          <option value="4.5">4.5+</option>
        </select>
        <select className="input py-1.5" value={f.style} onChange={(e) => setF({ ...f, style: e.target.value })} aria-label="Style">
          <option value="">Any style</option>
          {["traditional", "modern", "minimal", "royal"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {category.id === "caterer" ? (
          <select className="input py-1.5" value={f.food} onChange={(e) => setF({ ...f, food: e.target.value })} aria-label="Food requirement">
            <option value="">Any cuisine</option>
            <option value="halal">Halal</option>
            <option value="jain">Jain</option>
          </select>
        ) : (
          <select className="input py-1.5" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })} aria-label="Sort">
            <option value="relevance">Best match</option>
            <option value="price">Lowest price</option>
            <option value="rating">Top rated</option>
          </select>
        )}
        <div className="col-span-2 flex flex-wrap items-center gap-3 text-sm sm:col-span-4 lg:col-span-7">
          {props.mainDate && (
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={f.onDate} onChange={(e) => setF({ ...f, onDate: e.target.checked })} className="accent-maroon-600" /> Free on {props.mainDate}
            </label>
          )}
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={f.verifiedOnly} onChange={(e) => setF({ ...f, verifiedOnly: e.target.checked })} className="accent-maroon-600" /> Verified only
          </label>
          {category.id === "caterer" && (
            <select className="input w-auto py-1" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })} aria-label="Sort">
              <option value="relevance">Best match</option>
              <option value="price">Lowest price</option>
              <option value="rating">Top rated</option>
            </select>
          )}
        </div>
      </div>

      {res.cityFallback && <p className="rounded-lg bg-info-100 px-3 py-2 text-sm text-info-600">No listed vendors in your city yet. Showing vendors from other cities who travel.</p>}

      {compared.length > 0 && <CompareTable vendors={compared} onClear={() => setCompare([])} category={category.id} planned={planned} />}

      <ul className="grid gap-3 lg:grid-cols-2">
        {res.vendors.slice(0, 30).map((v) => {
          const hasLead = props.openLeadVendorIds.includes(v.id);
          const over = v.estimate.min > planned;
          return (
            <li key={v.id} className={cx("card flex flex-col gap-2", !v.verified && "opacity-75")}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="font-medium">{v.name}</h3>
                    <Chip tone="info">Sample vendor</Chip>
                    {v.verified ? <Chip tone="good">Verified partner (sample)</Chip> : <Chip>Not yet verified</Chip>}
                    {v.featured && <Chip tone="warn">Sponsored</Chip>}
                  </div>
                  <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">
                    <Stars rating={v.rating} count={v.reviewCount} />
                    <span>Replies in ~{v.responseHours}h</span>
                    <span className="capitalize">{v.styles.join(", ")}</span>
                  </div>
                  <div className="text-xs text-muted">
                    Based in {titleCity(v.city)}{props.city && v.city !== props.city ? ` · serves ${titleCity(props.city)}; travel charges may apply` : ""}
                  </div>
                </div>
                <label className="flex items-center gap-1 text-xs text-muted">
                  <input
                    type="checkbox"
                    className="accent-maroon-600"
                    checked={compare.includes(v.id)}
                    disabled={!compare.includes(v.id) && compare.length >= 3}
                    onChange={(e) => setCompare(e.target.checked ? [...compare, v.id] : compare.filter((x) => x !== v.id))}
                  />
                  Compare
                </label>
              </div>
              <div className="flex items-baseline gap-2">
                <span className={cx("font-serif text-lg font-semibold", over && "text-warn-600")}>
                  {inrShort(v.estimate.min)}–{inrShort(v.estimate.max)}
                </span>
                <span className="text-xs text-muted">
                  {v.estimate.note} · from {inr(v.priceMin)}
                  {PRICE_UNIT_LABEL[v.priceUnit] ?? ""}
                </span>
              </div>
              {over && <p className="text-xs text-warn-600">Starts above your {inrShort(planned)} budget for this category</p>}
              <Highlights v={v} />
              {expanded === v.id && <Detail v={v} />}
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                {hasLead ? (
                  <Chip tone="brand">Contact shared</Chip>
                ) : !v.verified ? (
                  <span className="text-xs text-muted">Not yet verified. They can take requests once our team checks their GST and PAN.</span>
                ) : category.appointmentOnly ? (
                  <button className="btn-primary px-3 py-1.5 text-xs" disabled={!v.verified} onClick={() => setLeadFor(v)}>
                    Book an appointment
                  </button>
                ) : (
                  <button className="btn-primary px-3 py-1.5 text-xs" disabled={!v.verified} onClick={() => setLeadFor(v)} title={v.verified ? "" : "Unverified vendors can't receive leads yet"}>
                    Share my contact
                  </button>
                )}
                <button className="btn-ghost px-2 py-1.5 text-xs" onClick={() => setExpanded(expanded === v.id ? null : v.id)}>
                  {expanded === v.id ? "Less" : "Details and packages"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {leadFor && <LeadModal vendor={leadFor} {...props} onClose={() => setLeadFor(null)} />}
    </section>
  );
}

function Highlights({ v }: { v: V }) {
  const a = v.attrs as Record<string, unknown>;
  const items: string[] = [];
  if (v.categoryId === "venue") {
    items.push(`${v.capacityMin}–${v.capacityMax} guests`, `${a.kind}`);
    if (a.rooms) items.push(`${a.rooms} rooms`);
    items.push(a.outsideCaterer ? "Outside caterer OK" : "In-house catering only", a.alcohol ? "Alcohol allowed" : "No alcohol", `Curfew ${a.curfew}`);
  } else if (v.categoryId === "caterer") {
    items.push(...((a.cuisines as string[]) ?? []));
    if (a.jain) items.push("Jain");
    if (a.halal) items.push("Halal");
    if (!a.nonVeg) items.push("Pure veg");
    items.push(`${a.liveCounters} live counters`, `Staff ${a.staffRatio}`);
  } else if (v.categoryId === "photographer") {
    if (a.drone) items.push("Drone");
    if (a.reels) items.push("Reels");
    items.push(`${a.albums} album(s)`, `Delivery ${a.deliveryWeeks} wks`, `Team of ${a.teamSize}`);
  } else if (v.categoryId === "officiant") {
    items.push(...((a.rituals as string[]) ?? []), ...((a.languages as string[]) ?? []));
  } else if (v.categoryId === "decorator") {
    items.push(`Setup ${a.setupHours}h`, `Teardown ${a.teardownHours}h`);
    if (a.eco) items.push("Eco-friendly");
  }
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {items.slice(0, 7).map((i) => (
        <span key={i} className="rounded-md bg-ivory px-1.5 py-0.5 text-[11px] capitalize text-muted">
          {i}
        </span>
      ))}
    </div>
  );
}

function Detail({ v }: { v: V }) {
  const next = v.blockedDates.filter((d) => d >= new Date().toISOString().slice(0, 10)).slice(0, 6);
  return (
    <div className="rounded-xl bg-ivory p-3 text-sm">
      <p className="text-muted">{v.about}</p>
      <h4 className="mt-2 text-xs font-semibold uppercase tracking-wide text-muted">Packages</h4>
      <ul className="mt-1 space-y-1">
        {v.packages.map((p) => (
          <li key={p.id} className="flex justify-between gap-2">
            <span>
              {p.name} <span className="text-xs text-muted">· {p.inclusions.join(", ")}</span>
            </span>
            <span className="font-medium">
              {inr(p.price)}
              <span className="text-xs text-muted">{PRICE_UNIT_LABEL[v.priceUnit] ?? ""}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">Already booked on: {next.join(", ") || "no upcoming dates"}{v.blockedDates.length > 6 && " …"}</p>
      <p className="mt-1 text-xs text-muted">Serves: {v.serviceCities.map(titleCity).join(", ")}</p>
    </div>
  );
}

function CompareTable({ vendors, onClear, category, planned }: { vendors: V[]; onClear: () => void; category: string; planned: number }) {
  const rows: [string, (v: V) => React.ReactNode][] = [
    ["All-in estimate", (v) => `${inrShort(v.estimate.min)}–${inrShort(v.estimate.max)}`],
    ["vs budget", (v) => (v.estimate.min <= planned ? <span className="text-henna-600">Within</span> : <span className="text-warn-600">+{inrShort(v.estimate.min - planned)}</span>)],
    ["Rating", (v) => `${v.rating} (${v.reviewCount})`],
    ["Verified", (v) => (v.verified ? "Yes" : "Pending")],
    ["Response time", (v) => `~${v.responseHours}h`],
    ["Style", (v) => v.styles.join(", ")],
  ];
  if (category === "venue") rows.push(["Capacity", (v) => `${v.capacityMin}–${v.capacityMax}`], ["Outside caterer", (v) => ((v.attrs as { outsideCaterer?: boolean }).outsideCaterer ? "Allowed" : "No")], ["Curfew", (v) => String((v.attrs as { curfew?: string }).curfew)]);
  if (category === "caterer") rows.push(["Jain / Halal", (v) => `${(v.attrs as { jain?: boolean }).jain ? "Jain: yes" : "Jain: no"} / ${(v.attrs as { halal?: boolean }).halal ? "Halal: yes" : "Halal: no"}`]);
  return (
    <div className="card overflow-x-auto">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-serif font-semibold">Compare ({vendors.length}/3)</h3>
        <button className="btn-ghost py-1 text-xs" onClick={onClear}>
          Clear
        </button>
      </div>
      <table className="w-full min-w-[480px] text-sm">
        <thead>
          <tr>
            <th />
            {vendors.map((v) => (
              <th key={v.id} className="px-2 py-1 text-left font-medium">
                {v.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, fn]) => (
            <tr key={label} className="border-t border-line">
              <td className="py-1.5 pr-2 text-xs text-muted">{label}</td>
              {vendors.map((v) => (
                <td key={v.id} className="px-2 py-1.5 capitalize">
                  {fn(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const WINDOWS = ["Weekdays 10 AM–1 PM", "Weekdays 6–9 PM", "Weekends 10 AM–1 PM", "Weekends 4–7 PM"];

function LeadModal({ vendor, weddingId, events, contacts, defaultContactId, mainDate, guests, planned, category, onClose }: { vendor: V; onClose: () => void } & Parameters<typeof VendorDiscovery>[0]) {
  const router = useRouter();
  const [form, setForm] = useState({
    eventIds: events.map((e) => e.id),
    date: mainDate ?? "",
    guestCount: guests,
    budgetMin: Math.round(planned * 0.8),
    budgetMax: planned,
    notes: "",
    callbackDate: "",
    callbackWindow: WINDOWS[1],
    callContactId: defaultContactId ?? contacts.find((c) => c.isPrimary)?.id ?? "",
    consent: false,
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const caller = contacts.find((c) => c.id === form.callContactId);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center" role="dialog" aria-modal aria-label={`Share contact with ${vendor.name}`} onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-paper p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-serif text-xl font-semibold">{category.appointmentOnly ? "Request an appointment" : "Share your contact"}</h2>
        <p className="text-sm text-muted">
          {vendor.name} gets your date, guest count and budget, and calls back in the window you choose, usually within {vendor.responseHours}h. Every vendor has to respond within 24 hours.
        </p>
        <form
          className="mt-4 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setErr("");
            try {
              await api("/api/leads", "POST", { ...form, weddingId, vendorId: vendor.id, date: form.date || undefined });
              onClose();
              router.refresh();
            } catch (x) {
              setErr((x as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {events.length > 0 && (
            <div>
              <span className="label">For which events?</span>
              <div className="flex flex-wrap gap-1.5">
                {events.map((ev) => {
                  const on = form.eventIds.includes(ev.id);
                  return (
                    <button type="button" key={ev.id} onClick={() => setForm({ ...form, eventIds: on ? form.eventIds.filter((x) => x !== ev.id) : [...form.eventIds, ev.id] })} className={cx("chip border px-2.5 py-1", on ? "border-maroon-600 bg-maroon-50 text-maroon-700" : "border-line text-muted")}>
                      {ev.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="label">Date</span>
              <input type="date" className="input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </label>
            <label>
              <span className="label">Guests</span>
              <input type="number" className="input" value={form.guestCount} onChange={(e) => setForm({ ...form, guestCount: Number(e.target.value) })} />
            </label>
            <label>
              <span className="label">Budget from (₹)</span>
              <input type="number" className="input" value={form.budgetMin} onChange={(e) => setForm({ ...form, budgetMin: Number(e.target.value) })} />
            </label>
            <label>
              <span className="label">Budget up to (₹)</span>
              <input type="number" className="input" value={form.budgetMax} onChange={(e) => setForm({ ...form, budgetMax: Number(e.target.value) })} />
            </label>
            <label>
              <span className="label">Call back on</span>
              <input type="date" className="input" value={form.callbackDate} onChange={(e) => setForm({ ...form, callbackDate: e.target.value })} />
            </label>
            <label>
              <span className="label">Time window</span>
              <select className="input" value={form.callbackWindow} onChange={(e) => setForm({ ...form, callbackWindow: e.target.value })}>
                {WINDOWS.map((w) => (
                  <option key={w}>{w}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="block">
            <span className="label">Who should they call?</span>
            <select className="input" value={form.callContactId} onChange={(e) => setForm({ ...form, callContactId: e.target.value })}>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.isPrimary ? "primary contact" : c.relation})
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Notes for the vendor</span>
            <textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="e.g. need a Jain counter, outdoor mandap, rain plan" />
          </label>
          <label className="flex items-start gap-2 rounded-lg bg-ivory p-3 text-sm">
            <input type="checkbox" required className="mt-0.5 accent-maroon-600" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
            <span>
              I agree to share <b>{caller?.name ?? "this contact"}</b>&apos;s name and phone number with {vendor.name} for this enquiry only. You can withdraw consent at any time.
            </span>
          </label>
          {err && <p className="text-sm text-risk-600">{err}</p>}
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button className="btn-primary ml-auto" disabled={busy || !form.consent}>
              {busy ? "Sharing…" : "Share contact"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
