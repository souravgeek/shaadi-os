import { addDays, daysBetween } from "./dates";
import type { Guest, HotelBlock, RoomAllocation, Side } from "./types";

export interface Household {
  key: string;
  people: number;
  side: Side;
  elder: boolean;
  kids: number;
  arrival: string;
  departure: string;
  guestIds: string[];
  rooms: number;
}

/** Rooms a household needs: two adults a room, a third person on an extra bed. */
export const roomsFor = (people: number) => (people <= 3 ? 1 : Math.ceil(people / 3));

/** Nights a stay covers: from arrival (inclusive) to departure (exclusive). */
export function nights(from: string, to: string): string[] {
  const n = Math.max(daysBetween(from, to), 0);
  return Array.from({ length: n }, (_, i) => addDays(from, i));
}

/** Guests who need a room, grouped by household (Part A §5.4 demand). */
export function householdsNeedingStay(guests: Guest[], mainDate?: string): Household[] {
  const map = new Map<string, Household>();
  const fallbackIn = mainDate ? addDays(mainDate, -1) : undefined;
  const fallbackOut = mainDate ? addDays(mainDate, 1) : undefined;
  for (const g of guests) {
    if (!g.needsStay || g.approval === "pending") continue;
    const key = g.group || g.name;
    const arrival = g.arrival ?? fallbackIn;
    const departure = g.departure ?? fallbackOut;
    if (!arrival || !departure) continue;
    const h = map.get(key) ?? { key, people: 0, side: g.side, elder: false, kids: 0, arrival, departure, guestIds: [], rooms: 0 };
    h.people += 1 + g.plusOnes;
    h.kids += g.kids ?? 0;
    h.elder ||= !!g.elder;
    if (arrival < h.arrival) h.arrival = arrival;
    if (departure > h.departure) h.departure = departure;
    h.guestIds.push(g.id);
    map.set(key, h);
  }
  return [...map.values()].map((h) => ({ ...h, rooms: roomsFor(h.people) }));
}

export interface NightRow { night: string; demand: number; supply: number; allocated: number; short: number }

/** Heat grid of nights × rooms (Part A §5.4): demand vs blocked rooms, with the shortfall. */
export function demandGrid(households: Household[], hotels: HotelBlock[], allocations: RoomAllocation[] = []): NightRow[] {
  const all = new Set<string>();
  for (const h of households) for (const n of nights(h.arrival, h.departure)) all.add(n);
  for (const b of hotels) for (const n of nights(b.checkIn, b.checkOut)) all.add(n);
  return [...all].sort().map((night) => {
    const demand = households.filter((h) => h.arrival <= night && night < h.departure).reduce((s, h) => s + h.rooms, 0);
    const supply = hotels.filter((b) => b.checkIn <= night && night < b.checkOut).reduce((s, b) => s + b.rooms, 0);
    const allocated = allocations.filter((a) => a.from <= night && night < a.to).reduce((s, a) => s + roomsFor(a.people), 0);
    return { night, demand, supply, allocated, short: Math.max(demand - supply, 0) };
  });
}

function freeRooms(hotel: HotelBlock, allocs: RoomAllocation[], from: string, to: string): number {
  let min = Infinity;
  for (const n of nights(from, to)) {
    if (n < hotel.checkIn || n >= hotel.checkOut) return 0;
    const used = allocs.filter((a) => a.hotelId === hotel.id && a.from <= n && n < a.to).reduce((s, a) => s + roomsFor(a.people), 0);
    min = Math.min(min, hotel.rooms - used);
  }
  return min === Infinity ? 0 : min;
}

/**
 * Auto-allocate (Part A §5.4): manual placements stay; elders and families with kids go first
 * to the nearest hotel; a household is never split across hotels; each side prefers the hotel its
 * family is paying for; hotels are filled one at a time to keep the number of hotels low.
 */
export function autoAllocate(households: Household[], hotels: HotelBlock[], existing: RoomAllocation[], newId: () => string, weddingId: string): { allocations: RoomAllocation[]; unplaced: Household[] } {
  const manual = existing.filter((a) => a.manual && households.some((h) => h.key === a.household));
  const allocs = [...manual];
  const placed = new Set(manual.map((a) => a.household));
  const order = [...households].filter((h) => !placed.has(h.key)).sort((a, b) => Number(b.elder) - Number(a.elder) || b.kids - a.kids || b.people - a.people);
  const unplaced: Household[] = [];
  for (const h of order) {
    const ranked = [...hotels].sort(
      (a, b) =>
        Number(b.payer === h.side) - Number(a.payer === h.side) ||
        (h.elder ? (a.distanceKm ?? 99) - (b.distanceKm ?? 99) : 0) ||
        allocs.filter((x) => x.hotelId === b.id).length - allocs.filter((x) => x.hotelId === a.id).length,
    );
    const hotel = ranked.find((b) => freeRooms(b, allocs, h.arrival, h.departure) >= h.rooms);
    if (!hotel) {
      unplaced.push(h);
      continue;
    }
    allocs.push({ id: newId(), weddingId, hotelId: hotel.id, household: h.key, people: h.people, from: h.arrival, to: h.departure });
  }
  return { allocations: allocs, unplaced };
}

export function roomingRows(hotel: HotelBlock, allocations: RoomAllocation[], households: Household[]): string[] {
  return allocations
    .filter((a) => a.hotelId === hotel.id)
    .sort((a, b) => a.household.localeCompare(b.household))
    .map((a) => {
      const h = households.find((x) => x.key === a.household);
      const notes = [h?.elder ? "elder: ground floor or near lift" : "", h?.kids ? `${h.kids} child(ren): extra bed` : ""].filter(Boolean).join("; ");
      return `${a.household} | ${a.people} guests | ${roomsFor(a.people)} room(s) | ${a.from} to ${a.to}${notes ? ` | ${notes}` : ""}`;
    });
}

/** What changed since the list was last sent to the hotel. */
export function roomingDiff(prev: string[] = [], now: string[]): { added: string[]; removed: string[] } {
  const p = new Set(prev);
  const n = new Set(now);
  return { added: now.filter((r) => !p.has(r)), removed: prev.filter((r) => !n.has(r)) };
}
