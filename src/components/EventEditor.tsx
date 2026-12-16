"use client";

import { useState } from "react";
import type { WeddingEvent } from "@/domain/types";
import type { City } from "@/domain/config";
import { cx } from "@/lib/format";
import { daysBetween } from "@/domain/dates";

const VENUE_TYPES = ["hotel", "banquet", "farmhouse", "resort", "home", "temple_hall", "gurdwara_hall", "masjid_hall", "beach", "palace"];
const FOOD = ["veg", "non_veg", "jain", "halal"];

export type EditableEvent = Omit<WeddingEvent, "weddingId"> & { weddingId?: string };

export function EventEditor({ events, onChange, cities }: { events: EditableEvent[]; onChange: (e: EditableEvent[]) => void; cities: City[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const update = (id: string, patch: Partial<EditableEvent>) => onChange(events.map((e) => (e.id === id ? { ...e, ...patch } : e)));

  const enabled = events.filter((e) => e.enabled);
  const peak = Math.max(0, ...enabled.map((e) => e.guestsBride + e.guestsGroom));
  const dates = enabled.map((e) => e.date).filter(Boolean).sort() as string[];
  const span = dates.length ? daysBetween(dates[0], dates[dates.length - 1]) + 1 : 0;
  const guestNights = Math.round(peak * 0.3) * Math.max(span - 1, 1);

  return (
    <div>
      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        <Stat label="Events on" value={String(enabled.length)} />
        <Stat label="Peak guests" value={String(peak)} />
        <Stat label="Guest-nights (est.)" value={span ? String(guestNights) : "—"} hint="~30% outstation guests × nights" />
      </div>

      <ul className="divide-y divide-line rounded-xl border border-line bg-paper">
        {events.map((e) => (
          <li key={e.id} className="p-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={e.enabled}
                aria-label={`Include ${e.name}`}
                onClick={() => update(e.id, { enabled: !e.enabled })}
                className={cx("relative h-6 w-11 shrink-0 rounded-full transition", e.enabled ? "bg-maroon-600" : "bg-line")}
              >
                <span className={cx("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition", e.enabled ? "left-5.5" : "left-0.5")} />
              </button>
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === e.id ? null : e.id)}>
                <div className={cx("font-medium", !e.enabled && "text-muted line-through")}>{e.name}</div>
                <div className="text-xs text-muted">
                  {e.date ?? "date TBD"} · {cities.find((c) => c.id === e.city)?.label ?? "city TBD"} · {e.guestsBride + e.guestsGroom} guests · {e.venueType.replace("_", " ")}
                </div>
                {e.ritualDifference && <div className="mt-1 text-xs text-warn-600">Note: {e.ritualDifference}</div>}
              </button>
              <span className="text-muted">{open === e.id ? "Close" : "Edit"}</span>
            </div>
            {open === e.id && (
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <Field label="Event name">
                  <input className="input" value={e.name} onChange={(x) => update(e.id, { name: x.target.value })} />
                </Field>
                <Field label="City">
                  <select className="input" value={e.city ?? ""} onChange={(x) => update(e.id, { city: x.target.value })}>
                    <option value="">Choose…</option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Date and time">
                  <div className="flex gap-2">
                    <input type="date" className="input" value={e.date ?? ""} onChange={(x) => update(e.id, { date: x.target.value || undefined })} />
                    <input type="time" className="input w-28" value={e.time ?? ""} onChange={(x) => update(e.id, { time: x.target.value || undefined })} />
                  </div>
                </Field>
                <Field label="Guests: bride side">
                  <input type="number" min={0} className="input" value={e.guestsBride} onChange={(x) => update(e.id, { guestsBride: Number(x.target.value) })} />
                </Field>
                <Field label="Guests: groom side">
                  <input type="number" min={0} className="input" value={e.guestsGroom} onChange={(x) => update(e.id, { guestsGroom: Number(x.target.value) })} />
                </Field>
                <Field label="Venue type">
                  <select className="input" value={e.venueType} onChange={(x) => update(e.id, { venueType: x.target.value })}>
                    {VENUE_TYPES.map((v) => (
                      <option key={v} value={v}>{v.replace("_", " ")}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Setting">
                  <select className="input" value={e.setting} onChange={(x) => update(e.id, { setting: x.target.value as EditableEvent["setting"] })}>
                    <option value="either">Indoor or outdoor</option>
                    <option value="indoor">Indoor</option>
                    <option value="outdoor">Outdoor</option>
                  </select>
                </Field>
                <Field label="Time of day">
                  <select className="input" value={e.timeOfDay} onChange={(x) => update(e.id, { timeOfDay: x.target.value })}>
                    {["day", "evening", "night"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Food">
                  <div className="flex flex-wrap gap-1.5">
                    {FOOD.map((f) => {
                      const on = e.food.includes(f);
                      return (
                        <button
                          type="button"
                          key={f}
                          onClick={() => update(e.id, { food: on ? e.food.filter((x) => x !== f) : [...e.food, f] })}
                          className={cx("chip border", on ? "border-maroon-500 bg-maroon-50 text-maroon-700" : "border-line text-muted")}
                        >
                          {f.replace("_", "-")}
                        </button>
                      );
                    })}
                  </div>
                </Field>
              </div>
            )}
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="btn-ghost mt-2"
        onClick={() => {
          const id = `new_${Date.now()}`;
          onChange([
            ...events,
            { id, name: "Custom event", enabled: true, guestsBride: 50, guestsGroom: 50, venueType: "banquet", setting: "either", timeOfDay: "evening", food: ["veg"], vendorCategories: ["venue", "caterer", "decorator", "photographer"], city: events[0]?.city },
          ]);
          setOpen(id);
        }}
      >
        + Add custom event
      </button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl bg-maroon-50 p-2" title={hint}>
      <div className="font-serif text-xl font-semibold">{value}</div>
      <div className="text-[11px] text-muted">{label}</div>
    </div>
  );
}
