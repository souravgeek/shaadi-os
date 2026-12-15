import type { CallOutcome, Guest, InviteOverride, Rsvp, WeddingEvent } from "./types";

const key = (guestId: string, eventId: string) => `${guestId}:${eventId}`;

export function indexInvites(overrides: InviteOverride[]) {
  return new Map(overrides.map((o) => [key(o.guestId, o.eventId), o]));
}

/** Default: every guest is invited to every enabled event unless toggled off. */
export function isInvited(idx: Map<string, InviteOverride>, guestId: string, eventId: string): boolean {
  return idx.get(key(guestId, eventId))?.invited ?? true;
}

export function rsvpOf(idx: Map<string, InviteOverride>, guestId: string, eventId: string): Rsvp {
  return idx.get(key(guestId, eventId))?.rsvp ?? "pending";
}

export interface EventHeadcount {
  eventId: string;
  planned: number;
  invitedGuests: number;
  invitedHeads: number; // guests + plus-ones
  confirmedHeads: number;
  declined: number;
  maybe: number;
  pending: number;
  bride: number;
  groom: number;
  dietary: Record<string, number>;
  needStay: number;
}

export function headcount(event: WeddingEvent, guests: Guest[], overrides: InviteOverride[]): EventHeadcount {
  const idx = indexInvites(overrides);
  const h: EventHeadcount = {
    eventId: event.id,
    planned: event.guestsBride + event.guestsGroom,
    invitedGuests: 0,
    invitedHeads: 0,
    confirmedHeads: 0,
    declined: 0,
    maybe: 0,
    pending: 0,
    bride: 0,
    groom: 0,
    dietary: {},
    needStay: 0,
  };
  for (const g of guests) {
    if (!isInvited(idx, g.id, event.id)) continue;
    const heads = 1 + g.plusOnes;
    h.invitedGuests += 1;
    h.invitedHeads += heads;
    if (g.side === "bride") h.bride += heads;
    else if (g.side === "groom") h.groom += heads;
    const o = idx.get(key(g.id, event.id));
    const rsvp = o?.rsvp ?? "pending";
    if (rsvp === "confirmed") {
      const attending = o?.attendingCount ?? heads;
      h.confirmedHeads += attending;
      const diet = g.dietary || "unspecified";
      h.dietary[diet] = (h.dietary[diet] ?? 0) + attending;
      if (g.needsStay) h.needStay += attending;
    } else if (rsvp === "declined") h.declined += 1;
    else if (rsvp === "maybe") h.maybe += 1;
    else h.pending += 1;
  }
  return h;
}

/** Toggle one cell of the guests x events matrix. Returns the new override list. */
export function setInvite(overrides: InviteOverride[], guestId: string, eventId: string, invited: boolean): InviteOverride[] {
  const k = key(guestId, eventId);
  const rest = overrides.filter((o) => key(o.guestId, o.eventId) !== k);
  const prev = overrides.find((o) => key(o.guestId, o.eventId) === k);
  return [...rest, { ...prev, guestId, eventId, invited, ...(invited ? {} : { rsvp: undefined }) }];
}

/** Toggle a whole family/group for one event. */
export function setGroupInvite(
  overrides: InviteOverride[],
  guests: Guest[],
  group: string,
  eventId: string,
  invited: boolean,
): InviteOverride[] {
  return guests
    .filter((g) => g.group === group)
    .reduce((acc, g) => setInvite(acc, g.id, eventId, invited), overrides);
}

export function setRsvp(
  overrides: InviteOverride[],
  guestId: string,
  eventId: string,
  rsvp: Rsvp,
  attendingCount?: number,
): InviteOverride[] {
  const k = key(guestId, eventId);
  const prev = overrides.find((o) => key(o.guestId, o.eventId) === k);
  return [
    ...overrides.filter((o) => key(o.guestId, o.eventId) !== k),
    { ...prev, guestId, eventId, rsvp, attendingCount },
  ];
}

export const OUTCOME_TO_RSVP: Partial<Record<CallOutcome, Rsvp>> = {
  confirmed: "confirmed",
  declined: "declined",
  maybe: "maybe",
};

/** Parse a simple CSV (name,phone,side,relation,group,city,dietary,plusOnes) for guest import. */
export function parseGuestCsv(csv: string): Partial<Guest>[] {
  const lines = csv.trim().split(/\r?\n/).filter(Boolean);
  if (!lines.length) return [];
  const header = lines[0].toLowerCase().split(",").map((h) => h.trim());
  const hasHeader = header.includes("name");
  const cols = hasHeader ? header : ["name", "phone", "side", "relation", "group", "city", "dietary", "plusones"];
  return (hasHeader ? lines.slice(1) : lines).map((line) => {
    const cells = line.split(",").map((c) => c.trim());
    const get = (c: string) => cells[cols.indexOf(c)] || undefined;
    const side = get("side")?.toLowerCase();
    return {
      name: get("name") ?? "",
      phone: get("phone"),
      side: side === "groom" ? "groom" : side === "both" ? "both" : "bride",
      relation: get("relation"),
      group: get("group"),
      city: get("city"),
      dietary: get("dietary"),
      plusOnes: Number(get("plusones") ?? 0) || 0,
    };
  });
}
