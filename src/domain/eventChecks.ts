import { DATE_SIGNALS, cityById, cityLabel } from "./config";
import { daysBetween, hhmm, minutesOf } from "./dates";
import { sunsetIST } from "./sun";
import type { WeddingEvent } from "./types";

export interface EventCheck { eventId: string; severity: "warning" | "info"; message: string }

const OUTDOOR_VENUES = new Set(["farmhouse", "lawn", "outdoor", "beach", "resort"]);
const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

function window(e: WeddingEvent): [number, number] | undefined {
  const s = minutesOf(e.startTime);
  let end = minutesOf(e.endTime);
  if (s === undefined) return undefined;
  if (end === undefined) end = s + 180;
  if (end <= s) end += 24 * 60;
  return [s, end];
}

/**
 * Checks for the Events screen (Part A §5.1): overlaps, different cities on one day, outdoor
 * noise curfew, Maghrib breaks for Muslim events, festival windows, long gaps that strand
 * out-of-town guests, dates in the past.
 */
export function checkEvents(events: WeddingEvent[], opts: { traditionIds: string[]; today: string; muslim?: boolean }): EventCheck[] {
  const out: EventCheck[] = [];
  const on = events.filter((e) => e.enabled).sort((a, b) => `${a.date ?? "9"}${a.startTime ?? ""}`.localeCompare(`${b.date ?? "9"}${b.startTime ?? ""}`));
  for (let i = 0; i < on.length; i++) {
    const a = on[i];
    if (!a.date) {
      out.push({ eventId: a.id, severity: "info", message: `${a.name}: date pending.` });
      continue;
    }
    if (a.date < opts.today) out.push({ eventId: a.id, severity: "warning", message: `${a.name} is dated ${fmt(a.date)}, which is in the past.` });
    for (let j = i + 1; j < on.length; j++) {
      const b = on[j];
      if (b.date !== a.date) continue;
      const wa = window(a);
      const wb = window(b);
      if (wa && wb && wa[0] < wb[1] && wb[0] < wa[1])
        out.push({ eventId: b.id, severity: "warning", message: `${a.name} (${a.startTime}–${a.endTime}) and ${b.name} (${b.startTime}–${b.endTime}) overlap on ${fmt(a.date)}.` });
      else if (a.city && b.city && a.city !== b.city)
        out.push({ eventId: b.id, severity: "warning", message: `${a.name} is in ${cityLabel(a.city)} and ${b.name} in ${cityLabel(b.city)} on the same day. Leave travel time between them.` });
      else if (wa && wb && Math.abs(wb[0] - wa[1]) < 90 && wb[0] >= wa[1])
        out.push({ eventId: b.id, severity: "info", message: `Only ${wb[0] - wa[1]} minutes between ${a.name} and ${b.name}. Enough time to change and travel?` });
    }
    const w = window(a);
    if (w && w[1] > 22 * 60 && (OUTDOOR_VENUES.has(a.venueType) || a.setting === "outdoor"))
      out.push({ eventId: a.id, severity: "warning", message: `${a.name} runs to ${hhmm(w[1])} outdoors. Loudspeakers usually have to stop by 10 pm; move the music indoors or get a permit.` });
    const city = cityById(a.city);
    if (opts.muslim && w && city && "lat" in city) {
      const c = city as unknown as { lat: number; lng: number };
      const maghrib = minutesOf(sunsetIST(a.date, c.lat, c.lng))!;
      if (w[0] < maghrib + 20 && maghrib < w[1])
        out.push({ eventId: a.id, severity: "info", message: `Maghrib is around ${hhmm(maghrib)} in ${city.label} that day (sunset). Keep a 20-minute break and a prayer space.` });
    }
    for (const fw of DATE_SIGNALS.avoidWindows) {
      if (!(fw.appliesTo.includes("*") || fw.appliesTo.some((t) => opts.traditionIds.includes(t)))) continue;
      if (a.date >= fw.from && a.date <= fw.to)
        out.push({ eventId: a.id, severity: fw.severity === "info" ? "info" : "warning", message: `${a.name} falls in ${fw.label} (approximate dates; confirm with your family's calendar).` });
    }
    const next = on[i + 1];
    if (next?.date && daysBetween(a.date, next.date) > 2 && daysBetween(a.date, next.date) < 14)
      out.push({ eventId: next.id, severity: "info", message: `${daysBetween(a.date, next.date)} days between ${a.name} and ${next.name}. Out-of-town guests will need extra nights or a second trip.` });
  }
  return out;
}

/** "Turning off Cocktail party removes 140 meals, 1 DJ and ₹2.1 L from your plan" (§5.1). */
export function toggleImpact(event: WeddingEvent, others: WeddingEvent[], perPlate: number): { meals: number; vendors: string[]; amount: number } {
  const guests = event.guestsBride + event.guestsGroom;
  const othersCats = new Set(others.filter((e) => e.enabled && e.id !== event.id).flatMap((e) => e.vendorCategories));
  const vendors = event.vendorCategories.filter((c) => !othersCats.has(c));
  const meals = event.vendorCategories.includes("caterer") ? guests : 0;
  return { meals, vendors, amount: meals * perPlate };
}
