"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { EventCheck } from "@/domain/eventChecks";
import type { WeddingEvent } from "@/domain/types";
import { categoryById } from "@/domain/config";
import { api } from "@/lib/api";
import { eventColor } from "@/lib/eventColor";
import { cx, fmtDay, inrShort } from "@/lib/format";
import { Icon } from "../Icon";

interface Row { event: WeddingEvent; impact: { meals: number; vendors: string[]; amount: number }; capacity?: { planned: number; invited: number; confirmed: number } }

export function EventsTimeline({ weddingId, events, checks, cities, canEdit, canToggle, alcoholFree, weddingPincode, showMoney }: { weddingId: string; events: Row[]; checks: EventCheck[]; cities: { id: string; label: string }[]; canEdit: boolean; canToggle: boolean; alcoholFree: boolean; weddingPincode?: string; showMoney: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<WeddingEvent>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  const [newEv, setNewEv] = useState({ name: "", date: "", startTime: "18:00", endTime: "22:00" });

  const patch = async (id: string, body: Partial<WeddingEvent>) => {
    setBusy(id);
    setErr((e) => ({ ...e, [id]: "" }));
    try {
      await api(`/api/weddings/${weddingId}/events/${id}`, "PATCH", body);
      router.refresh();
      return true;
    } catch (e) {
      setErr((x) => ({ ...x, [id]: (e as Error).message }));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const general = checks.filter((c) => c.severity === "warning");
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
      <ol className="relative ml-2 border-l border-line">
        {events.map(({ event: e, impact, capacity }) => {
          const mine = checks.filter((c) => c.eventId === e.id);
          const editing = open === e.id;
          const v = { ...e, ...(editing ? draft : {}) };
          return (
            <li key={e.id} className={cx("relative pb-6 pl-6", !e.enabled && "opacity-60")}>
              <span className="absolute -left-[7px] top-2 h-3.5 w-3.5 rounded-full border-2 border-ivory" style={{ background: e.enabled ? eventColor(e.templateKey) : "var(--color-line)" }} />
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <h2 className="font-serif text-xl">{e.name}</h2>
                    <span className="text-sm text-muted">{fmtDay(e.date)}{e.startTime ? `, ${e.startTime}–${e.endTime ?? ""}` : ""} · {cities.find((c) => c.id === e.city)?.label ?? "City not set"}{e.pincode ? ` (${e.pincode})` : ""}</span>
                  </div>
                  <div className="mt-1 text-sm text-muted">
                    {e.guestsBride + e.guestsGroom} planned ({e.guestsBride} bride's side, {e.guestsGroom} groom's)
                    {capacity && e.enabled && <> · <span className="tnum">{capacity.invited}</span> invited · <span className="tnum">{capacity.confirmed}</span> confirmed</>}
                    {e.dressCode && <> · Dress: {e.dressCode}</>}
                    {e.alcohol ? " · Bar" : ""}
                  </div>
                  {capacity && e.enabled && capacity.planned > 0 && Math.abs(capacity.invited - capacity.planned) > capacity.planned * 0.25 && (
                    <p className="mt-1 text-sm text-warn-600">
                      {capacity.invited < capacity.planned ? `You planned ${capacity.planned} but invited ${capacity.invited}. Add guests, or lower the plan to about ${Math.ceil(capacity.invited * 1.05)}.` : `${capacity.invited} invited against ${capacity.planned} planned. Check the venue capacity and caterer count.`}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-muted">
                    {e.enabled ? "Turning this off" : "Turning this on"} {e.enabled ? "removes" : "adds"} {impact.meals ? `${impact.meals} meals` : "no meals"}
                    {impact.vendors.length ? `, ${impact.vendors.map((c) => categoryById(c)?.singular.toLowerCase()).join(", ")}` : ""}
                    {impact.amount && showMoney ? ` and about ${inrShort(impact.amount)} of food` : ""} {e.enabled ? "from" : "to"} your plan.
                  </p>
                  {mine.map((c, i) => <p key={i} className={cx("mt-1 text-sm", c.severity === "warning" ? "text-warn-600" : "text-info-600")}><Icon name={c.severity === "warning" ? "alert" : "info"} size={13} className="mr-1 inline" />{c.message}</p>)}
                  {e.ritualDifference && <p className="mt-1 text-sm text-warn-600">{e.ritualDifference}</p>}
                  {err[e.id] && <p className="mt-1 text-sm text-risk-600" role="alert">{err[e.id]}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {canToggle && (
                    <button type="button" role="switch" aria-checked={e.enabled} aria-label={`${e.enabled ? "Turn off" : "Turn on"} ${e.name}`} disabled={busy === e.id} onClick={() => patch(e.id, { enabled: !e.enabled })} className="flex min-h-10 items-center gap-2 text-sm">
                      <span className={cx("relative h-6 w-11 rounded-full transition", e.enabled ? "bg-maroon-600" : "bg-line")}>
                        <span className={cx("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", e.enabled ? "left-[22px]" : "left-0.5")} />
                      </span>
                      <span className="w-6 text-muted">{e.enabled ? "On" : "Off"}</span>
                    </button>
                  )}
                  {canEdit && <button className="btn-ghost min-h-9" onClick={() => { setOpen(editing ? null : e.id); setDraft({}); }}>{editing ? "Close" : "Edit"}</button>}
                </div>
              </div>
              {editing && (
                <form
                  className="mt-3 grid gap-3 rounded-[10px] border border-line bg-paper p-4 sm:grid-cols-3"
                  onSubmit={async (x) => {
                    x.preventDefault();
                    if (await patch(e.id, draft)) setOpen(null);
                  }}
                >
                  <F label="Name"><input className="input" value={v.name} onChange={(x) => setDraft({ ...draft, name: x.target.value })} /></F>
                  {canToggle && <F label="Date"><input type="date" className="input" value={v.date ?? ""} onChange={(x) => setDraft({ ...draft, date: x.target.value || undefined })} /></F>}
                  <F label="Starts"><input type="time" className="input" value={v.startTime ?? ""} onChange={(x) => setDraft({ ...draft, startTime: x.target.value })} /></F>
                  <F label="Ends"><input type="time" className="input" value={v.endTime ?? ""} onChange={(x) => setDraft({ ...draft, endTime: x.target.value })} /></F>
                  <F label="City">
                    <select className="input" value={v.city ?? ""} onChange={(x) => setDraft({ ...draft, city: x.target.value })}>
                      {cities.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </F>
                  <F label="Venue pincode (for vendor search)"><input inputMode="numeric" maxLength={6} className="input" placeholder={weddingPincode} value={v.pincode ?? ""} onChange={(x) => setDraft({ ...draft, pincode: x.target.value.replace(/\D/g, "") })} /></F>
                  <F label="Venue or home"><input className="input" value={v.venueName ?? ""} onChange={(x) => setDraft({ ...draft, venueName: x.target.value })} /></F>
                  <F label="Bride's side guests"><input type="number" min={0} className="input" value={v.guestsBride} onChange={(x) => setDraft({ ...draft, guestsBride: Number(x.target.value) })} /></F>
                  <F label="Groom's side guests"><input type="number" min={0} className="input" value={v.guestsGroom} onChange={(x) => setDraft({ ...draft, guestsGroom: Number(x.target.value) })} /></F>
                  <F label="Dress code"><input className="input" value={v.dressCode ?? ""} onChange={(x) => setDraft({ ...draft, dressCode: x.target.value })} /></F>
                  <F label="Setting">
                    <select className="input" value={v.setting} onChange={(x) => setDraft({ ...draft, setting: x.target.value as WeddingEvent["setting"] })}>
                      <option value="indoor">Indoor</option><option value="outdoor">Outdoor (have a rain plan)</option><option value="either">Either</option>
                    </select>
                  </F>
                  {!alcoholFree && (
                    <label className="flex items-center gap-2 text-sm sm:mt-6"><input type="checkbox" checked={!!v.alcohol} onChange={(x) => setDraft({ ...draft, alcohol: x.target.checked })} /> Alcohol served</label>
                  )}
                  <F label="Notes" wide><input className="input" value={v.notes ?? ""} onChange={(x) => setDraft({ ...draft, notes: x.target.value })} /></F>
                  <div className="flex gap-2 sm:col-span-3">
                    <button className="btn-primary" disabled={busy === e.id}>{busy === e.id ? "Saving…" : "Save changes"}</button>
                    <button type="button" className="btn-ghost" onClick={() => setOpen(null)}>Cancel</button>
                  </div>
                </form>
              )}
            </li>
          );
        })}
        {canToggle && (
          <li className="relative pl-6">
            <span className="absolute -left-[7px] top-2 h-3.5 w-3.5 rounded-full border-2 border-dashed border-line bg-ivory" />
            {!adding ? (
              <button className="btn-ghost" onClick={() => setAdding(true)}><Icon name="plus" />Add an event</button>
            ) : (
              <form className="grid gap-3 rounded-[10px] border border-line bg-paper p-4 sm:grid-cols-4" onSubmit={async (x) => {
                x.preventDefault();
                try {
                  await api(`/api/weddings/${weddingId}/events`, "POST", { ...newEv, date: newEv.date || undefined });
                  setAdding(false);
                  setNewEv({ name: "", date: "", startTime: "18:00", endTime: "22:00" });
                  router.refresh();
                } catch (er) {
                  setErr((m) => ({ ...m, new: (er as Error).message }));
                }
              }}>
                <F label="Name"><input required className="input" value={newEv.name} onChange={(x) => setNewEv({ ...newEv, name: x.target.value })} placeholder="e.g. Pool party" /></F>
                <F label="Date"><input type="date" className="input" value={newEv.date} onChange={(x) => setNewEv({ ...newEv, date: x.target.value })} /></F>
                <F label="Starts"><input type="time" className="input" value={newEv.startTime} onChange={(x) => setNewEv({ ...newEv, startTime: x.target.value })} /></F>
                <F label="Ends"><input type="time" className="input" value={newEv.endTime} onChange={(x) => setNewEv({ ...newEv, endTime: x.target.value })} /></F>
                {err.new && <p className="text-sm text-risk-600 sm:col-span-4">{err.new}</p>}
                <div className="flex gap-2 sm:col-span-4"><button className="btn-primary">Add event</button><button type="button" className="btn-ghost" onClick={() => setAdding(false)}>Cancel</button></div>
              </form>
            )}
          </li>
        )}
      </ol>
      <aside className="space-y-3">
        <h2 className="font-serif text-lg">Checks</h2>
        {general.length ? (
          <ul className="space-y-2 text-sm">{general.map((c, i) => <li key={i} className="text-warn-600">{c.message}</li>)}</ul>
        ) : (
          <p className="text-sm text-muted">No clashes found: overlaps, travel between cities, the 10 pm outdoor music limit, prayer times and festival windows all look fine.</p>
        )}
        <p className="text-xs text-muted">Festival windows are approximate. Confirm dates with your family's pandit or maulvi.</p>
      </aside>
    </div>
  );
}

function F({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={cx("block", wide && "sm:col-span-3")}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}
