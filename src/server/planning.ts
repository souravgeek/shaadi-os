import { cityById, categoryById } from "@/domain/config";
import { cascadeNotices, schedule } from "@/domain/dayof";
import { BAR_OPTIONS, menuCost, menuItem, MENU_TEMPLATES, menuWarnings, plateCount } from "@/domain/menu";
import { allows } from "@/domain/permissions";
import { autoAllocate, demandGrid, householdsNeedingStay, roomingDiff, roomingRows, roomsFor } from "@/domain/stay";
import { templatesFor } from "@/domain/templates";
import type { HotelBlock, Menu, WeddingEvent } from "@/domain/types";
import type { Viewer } from "./access";
import { BadRequest, Forbidden, NotFound } from "./errors";
import { audit, mutate, newId, nowISO, readDB, track } from "./store";

const must = <T,>(v: T | undefined, what: string): T => {
  if (!v) throw new NotFound(`${what} not found`);
  return v;
};
const actor = (v?: Viewer) => (v ? `${v.role}:${v.name}` : "owner");

// ---------------------------------------------------------------- Menu planner (Part A §5.2)
export function menuState(weddingId: string) {
  const db = readDB();
  const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
  const events = db.events.filter((e) => e.weddingId === weddingId && e.enabled);
  const guests = db.guests.filter((g) => g.weddingId === weddingId);
  const invites = db.invites.filter((i) => i.weddingId === weddingId);
  const priceIndex = cityById(w.weddingCity)?.priceIndex ?? 1;
  const halalOnly = w.traditionIds.includes("muslim");
  const alcoholFree = templatesFor(w.traditionIds).some((t) => t.alcoholFree);
  const menus = db.menus
    .filter((m) => m.weddingId === weddingId && events.some((e) => e.id === m.eventId))
    .map((m) => {
      const e = events.find((x) => x.id === m.eventId)!;
      const plates = plateCount(e, guests, invites, m);
      return { menu: m, event: e, plates, cost: menuCost(m, plates, priceIndex), warnings: menuWarnings(m, plates, e, halalOnly), barAllowed: !alcoholFree && e.alcohol !== false };
    })
    .sort((a, b) => (a.event.date ?? "9").localeCompare(b.event.date ?? "9"));
  const cateringPlanned = Math.round((w.totalBudget * (w.budgetSplit.catering ?? 0)) / 100);
  const total = menus.reduce((s, m) => s + m.cost.total, 0);
  return { wedding: w, menus, priceIndex, cateringPlanned, total, unplannedEvents: events.filter((e) => e.vendorCategories.includes("caterer") && !menus.some((m) => m.event.id === e.id)) };
}

export function createMenu(weddingId: string, eventId: string, templateId: string | undefined, viewer?: Viewer) {
  return mutate((db) => {
    const e = must(db.events.find((x) => x.id === eventId && x.weddingId === weddingId), "Event");
    if (db.menus.some((m) => m.eventId === eventId)) throw new BadRequest("This event already has a menu");
    const m: Menu = { id: newId("mn"), weddingId, eventId: e.id, templateId, itemIds: templateId && MENU_TEMPLATES[templateId] ? [...MENU_TEMPLATES[templateId].items] : [], wastagePct: 7, unconfirmedPct: 60, staffMeals: 20, bar: "none", versions: [], comments: [] };
    db.menus.push(m);
    audit(db, { weddingId, actor: actor(viewer), action: "menu_create", entity: "menu", entityId: m.id, detail: e.name });
    return m;
  });
}

export function updateMenu(weddingId: string, menuId: string, patch: Partial<Pick<Menu, "itemIds" | "wastagePct" | "unconfirmedPct" | "staffMeals" | "bar" | "templateId">>, viewer?: Viewer) {
  return mutate((db) => {
    const m = must(db.menus.find((x) => x.id === menuId && x.weddingId === weddingId), "Menu");
    if (m.frozen) throw new BadRequest("This menu is frozen. Unfreeze it to make changes (the frozen version stays in the history).");
    const w = db.weddings.find((x) => x.id === weddingId)!;
    const e = db.events.find((x) => x.id === m.eventId);
    if (patch.bar && patch.bar !== "none") {
      if (templatesFor(w.traditionIds).some((t) => t.alcoholFree) || e?.alcohol === false) throw new BadRequest("This event is alcohol-free, so bar options are hidden.");
      if (!BAR_OPTIONS[patch.bar]) throw new BadRequest("Unknown bar option");
    }
    if (patch.templateId !== undefined) {
      const t = MENU_TEMPLATES[patch.templateId];
      if (!t) throw new BadRequest("Unknown menu template");
      m.templateId = patch.templateId;
      m.itemIds = [...t.items];
    }
    if (patch.itemIds) m.itemIds = [...new Set(patch.itemIds.filter((id) => menuItem(id)))];
    if (patch.wastagePct !== undefined) m.wastagePct = Math.min(25, Math.max(0, Number(patch.wastagePct) || 0));
    if (patch.unconfirmedPct !== undefined) m.unconfirmedPct = Math.min(100, Math.max(0, Number(patch.unconfirmedPct) || 0));
    if (patch.staffMeals !== undefined) m.staffMeals = Math.max(0, Math.round(Number(patch.staffMeals) || 0));
    if (patch.bar) m.bar = patch.bar;
    return m;
  });
}

/** Freeze: a numbered version with plate count and cost, which quotes can be compared against. */
export function freezeMenu(weddingId: string, menuId: string, freeze: boolean, viewer?: Viewer) {
  return mutate((db) => {
    const m = must(db.menus.find((x) => x.id === menuId && x.weddingId === weddingId), "Menu");
    if (!freeze) {
      m.frozen = undefined;
      return m;
    }
    const state = menuState(weddingId).menus.find((x) => x.menu.id === menuId);
    if (!state) throw new BadRequest("Switch the event on before freezing its menu");
    if (!m.itemIds.length) throw new BadRequest("Add dishes before freezing the menu");
    const version = m.versions.length + 1;
    m.versions.push({ version, at: nowISO(), by: viewer?.name ?? "Couple", itemIds: [...m.itemIds], plates: state.plates.guestPlates, perPlate: state.cost.perPlate, total: state.cost.total });
    m.frozen = { at: nowISO(), by: viewer?.name ?? "Couple", version };
    audit(db, { weddingId, actor: actor(viewer), action: "menu_freeze", entity: "menu", entityId: m.id, detail: state.event.name });
    track(db, "menu_frozen", { items: m.itemIds.length }, weddingId);
    return m;
  });
}

export function commentMenu(weddingId: string, menuId: string, text: string, viewer?: Viewer) {
  return mutate((db) => {
    const m = must(db.menus.find((x) => x.id === menuId && x.weddingId === weddingId), "Menu");
    if (!text?.trim()) throw new BadRequest("Write a comment first");
    m.comments.push({ by: viewer ? `${viewer.name}${viewer.relation ? ` (${viewer.relation})` : ""}` : "Couple", at: nowISO(), text: text.trim().slice(0, 500) });
    return m;
  });
}

// ---------------------------------------------------------------- Stay and travel (Part A §5.4, §5.5)
export function stayState(weddingId: string, viewer?: Viewer) {
  const db = readDB();
  const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
  let guests = db.guests.filter((g) => g.weddingId === weddingId && g.approval !== "pending");
  if (viewer && !allows(viewer, "guests.view_all")) guests = guests.filter((g) => g.addedByContactId === viewer.contactId);
  const allGuests = !viewer || allows(viewer, "guests.view_all");
  const money = !viewer || allows(viewer, "budget.view");
  const hotels = db.hotels.filter(h => h.weddingId === weddingId).map(h => ({
    ...h, ratePerNight: money ? h.ratePerNight : 0, lastSent: allGuests ? h.lastSent : undefined,
  }));
  const households = householdsNeedingStay(guests, w.mainDate);
  const visible = new Set(households.map(h => h.key));
  const allocations = db.allocations.filter(a => a.weddingId === weddingId && (allGuests || visible.has(a.household)));
  const grid = demandGrid(households, hotels, allocations);
  const placed = new Set(allocations.map((a) => a.household));
  const lists = hotels.map((h) => {
    const rows = roomingRows(h, allocations, households);
    return { hotel: h, rows, diff: roomingDiff(h.lastSent?.rows, rows), cost: allocations.filter((a) => a.hotelId === h.id).reduce((s, a) => s + roomsFor(a.people) * h.ratePerNight * Math.max(1, (new Date(a.to).getTime() - new Date(a.from).getTime()) / 86_400_000), 0) };
  });
  const arrivals = guests
    .filter((g) => g.needsTravel || g.arrival)
    .map((g) => ({ guest: g, people: 1 + g.plusOnes }))
    .sort((a, b) => `${a.guest.arrival ?? "9"}${a.guest.travelMode ?? ""}`.localeCompare(`${b.guest.arrival ?? "9"}${b.guest.travelMode ?? ""}`));
  return { wedding: w, hotels, households, allocations, grid, unplaced: households.filter((h) => !placed.has(h.key)), lists, arrivals };
}

export function addHotel(weddingId: string, input: Partial<HotelBlock>, viewer?: Viewer) {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
    if (!input.name?.trim()) throw new BadRequest("Hotel name?");
    const rooms = Math.round(Number(input.rooms));
    if (!(rooms > 0)) throw new BadRequest("How many rooms are blocked?");
    const checkIn = input.checkIn || (w.mainDate ? new Date(new Date(w.mainDate).getTime() - 2 * 86_400_000).toISOString().slice(0, 10) : undefined);
    const checkOut = input.checkOut || (w.mainDate ? new Date(new Date(w.mainDate).getTime() + 2 * 86_400_000).toISOString().slice(0, 10) : undefined);
    if (!checkIn || !checkOut || checkOut <= checkIn) throw new BadRequest("Check-out must be after check-in");
    const h: HotelBlock = { id: newId("ht"), weddingId, name: input.name.trim(), roomType: input.roomType || "Double", rooms, ratePerNight: Math.max(0, Math.round(Number(input.ratePerNight) || 0)), checkIn, checkOut, releaseDate: input.releaseDate, payer: input.payer ?? "both", distanceKm: input.distanceKm ? Number(input.distanceKm) : undefined };
    db.hotels.push(h);
    audit(db, { weddingId, actor: actor(viewer), action: "hotel_add", entity: "hotel", entityId: h.id, detail: h.name });
    return h;
  });
}

export function deleteHotel(weddingId: string, hotelId: string) {
  return mutate((db) => {
    db.hotels = db.hotels.filter((h) => !(h.id === hotelId && h.weddingId === weddingId));
    db.allocations = db.allocations.filter((a) => a.hotelId !== hotelId);
  });
}

export function autoAllocateRooms(weddingId: string, viewer?: Viewer) {
  return mutate((db) => {
    const s = stayState(weddingId);
    const { allocations, unplaced } = autoAllocate(s.households, s.hotels, s.allocations, () => newId("ra"), weddingId);
    db.allocations = [...db.allocations.filter((a) => a.weddingId !== weddingId), ...allocations];
    audit(db, { weddingId, actor: actor(viewer), action: "rooms_allocate", entity: "rooms", entityId: weddingId, detail: `${allocations.length} placed, ${unplaced.length} waiting` });
    track(db, "rooms_allocated", { placed: allocations.length, unplaced: unplaced.length }, weddingId);
    return { placed: allocations.length, unplaced: unplaced.map((h) => h.key) };
  });
}

/** Drag a household to another hotel (or "none" to unassign). Manual moves survive auto-allocate. */
export function moveHousehold(weddingId: string, household: string, hotelId: string | null, viewer?: Viewer) {
  return mutate((db) => {
    const s = stayState(weddingId);
    const h = must(s.households.find((x) => x.key === household), "Household");
    db.allocations = db.allocations.filter((a) => !(a.weddingId === weddingId && a.household === household));
    if (hotelId) {
      const hotel = must(s.hotels.find((x) => x.id === hotelId), "Hotel");
      if (h.arrival < hotel.checkIn || h.departure > hotel.checkOut) throw new BadRequest(`${hotel.name}'s block runs ${hotel.checkIn} to ${hotel.checkOut}; ${household} stays ${h.arrival} to ${h.departure}.`);
      db.allocations.push({ id: newId("ra"), weddingId, hotelId, household, people: h.people, from: h.arrival, to: h.departure, manual: true });
    }
    audit(db, { weddingId, actor: actor(viewer), action: "room_move", entity: "rooms", entityId: household });
    return { ok: true };
  });
}

export function markRoomingSent(weddingId: string, hotelId: string) {
  return mutate((db) => {
    const s = stayState(weddingId);
    const list = must(s.lists.find((l) => l.hotel.id === hotelId), "Hotel");
    const h = db.hotels.find((x) => x.id === hotelId)!;
    h.lastSent = { at: nowISO(), rows: list.rows };
    return h;
  });
}

// ---------------------------------------------------------------- Day-of (Part A §5.11)
export function dayOfState(weddingId: string) {
  const db = readDB();
  const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
  const events = db.events.filter((e) => e.weddingId === weddingId && e.enabled).sort((a, b) => `${a.date ?? "9"}${a.startTime ?? ""}`.localeCompare(`${b.date ?? "9"}${b.startTime ?? ""}`));
  const bookings = db.bookings.filter((b) => b.weddingId === weddingId && b.status !== "cancelled");
  const decisions = db.decisions.filter((d) => d.weddingId === weddingId && d.decision === "yes");
  const vendorFor = (cat: string) => {
    const b = bookings.find((x) => x.categoryId === cat);
    if (b) return db.vendors.find((v) => v.id === b.vendorId)?.name ?? categoryById(cat)?.singular ?? cat;
    return decisions.find((d) => d.categoryId === cat)?.vendorName ?? `${categoryById(cat)?.singular ?? cat} (not booked yet)`;
  };
  return {
    wedding: w,
    events: events.map((e) => ({ event: e, schedule: schedule(e.blocks ?? []), checkins: db.checkins.filter((c) => c.eventId === e.id), vendors: [...new Set((e.blocks ?? []).map((b) => b.categoryId).filter(Boolean) as string[])].map((c) => ({ categoryId: c, name: vendorFor(c) })) })),
    notices: db.notices.filter((n) => n.weddingId === weddingId).slice(-30).reverse(),
    emergency: w.emergency ?? [],
    duties: db.contacts.filter((c) => c.weddingId === weddingId).map((c) => ({ contact: c, tasks: db.tasks.filter((t) => t.weddingId === weddingId && t.ownerContactId === c.id && t.status !== "done").slice(0, 6) })),
  };
}

export function delayBlock(weddingId: string, eventId: string, blockId: string, minutes: number, viewer?: Viewer) {
  return mutate((db) => {
    const e = must(db.events.find((x) => x.id === eventId && x.weddingId === weddingId), "Event");
    const blocks = e.blocks ?? [];
    const b = must(blocks.find((x) => x.id === blockId), "Block");
    const mins = Math.round(Number(minutes));
    if (!mins || Math.abs(mins) > 240) throw new BadRequest("Enter a delay between 1 and 240 minutes");
    const st = dayOfState(weddingId);
    const vendorName = (cat: string) => st.events.find((x) => x.event.id === eventId)?.vendors.find((v) => v.categoryId === cat)?.name ?? cat;
    const notices = cascadeNotices(blocks, blockId, mins, vendorName);
    b.delayMin = (b.delayMin ?? 0) + mins;
    for (const n of notices) db.notices.push({ id: newId("nt"), weddingId, eventId, to: n.to, text: n.text, at: nowISO() });
    audit(db, { weddingId, actor: actor(viewer), action: "delay", entity: "event", entityId: eventId, detail: `${b.title} +${mins} min` });
    return { notices };
  });
}

export function setBlockDone(weddingId: string, eventId: string, blockId: string, done: boolean) {
  return mutate((db) => {
    const e = must(db.events.find((x) => x.id === eventId && x.weddingId === weddingId), "Event");
    const b = must((e.blocks ?? []).find((x) => x.id === blockId), "Block");
    b.done = done;
    return b;
  });
}

export function addBlock(weddingId: string, eventId: string, input: { title: string; start: string; durationMin: number; categoryId?: string; owner?: string }) {
  return mutate((db) => {
    const e = must(db.events.find((x) => x.id === eventId && x.weddingId === weddingId), "Event");
    if (!input.title?.trim()) throw new BadRequest("Name the block");
    if (!/^\d{1,2}:\d{2}$/.test(input.start ?? "")) throw new BadRequest("Start time as HH:MM");
    e.blocks = [...(e.blocks ?? []), { id: newId("bl"), title: input.title.trim(), start: input.start, durationMin: Math.max(5, Math.round(Number(input.durationMin) || 30)), categoryId: input.categoryId || undefined, owner: input.owner }];
    return e;
  });
}

export function checkIn(weddingId: string, eventId: string, categoryId: string, status: "arrived" | "setup" | "ready") {
  return mutate((db) => {
    must(db.events.find((x) => x.id === eventId && x.weddingId === weddingId), "Event");
    db.checkins = db.checkins.filter((c) => !(c.eventId === eventId && c.categoryId === categoryId));
    db.checkins.push({ weddingId, eventId, categoryId, status, at: nowISO() });
    return { ok: true };
  });
}

export function setEmergency(weddingId: string, list: { label: string; phone: string }[], viewer?: Viewer) {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
    if (viewer && !allows(viewer, "dayof.run")) throw new Forbidden("Your role can't edit the emergency sheet.");
    w.emergency = list.filter((x) => x.label?.trim()).map((x) => ({ label: x.label.trim().slice(0, 80), phone: (x.phone ?? "").trim().slice(0, 30) })).slice(0, 30);
    return w.emergency;
  });
}

export type EventWithBlocks = WeddingEvent;
