import {
  BUDGET_BUCKETS,
  CITIES,
  MARKETPLACE,
  TRADITIONS,
  VENDOR_CATEGORIES,
  categoryById,
  cityById,
  defaultBudgetSplit,
} from "@/domain/config";
import { bucketForCategory, computeBudget, plannedAmount, settleSides } from "@/domain/budget";
import { generateTasks } from "@/domain/checklist";
import { addDays, daysBetween, nowShifted, today as todayISO } from "@/domain/dates";
import { checkEvents } from "@/domain/eventChecks";
import { headcount, OUTCOME_TO_RSVP, setGroupInvite, setInvite, setRsvp } from "@/domain/guests";
import { canTransitionLead, isOpen, LeadError, slaDue, validateNewLead } from "@/domain/leads";
import { defaultMenuTemplate, menuCost, MENU_COSTS, MENU_TEMPLATES, plateCount } from "@/domain/menu";
import { milestoneAmounts, transitionPayment, approvalStillNeeded } from "@/domain/payments";
import { allows, canEditGuest, roleOf } from "@/domain/permissions";
import { applicableCategories, computeProgress, eventProgress } from "@/domain/progress";
import { mulberry32 } from "@/domain/rng";
import { householdsNeedingStay, demandGrid } from "@/domain/stay";
import { computeSuggestions } from "@/domain/suggestions";
import { buildEvents, mainEventKey, templatesFor } from "@/domain/templates";
import { defaultQuoteLines, estimateCost, quoteTotals } from "@/domain/vendors";
import { simulateCall } from "@/domain/callSim";
import type {
  Actor,
  Contact,
  Decision,
  FinalizedVendorRecord,
  Guest,
  InviteOverride,
  Lead,
  LeadStatus,
  Menu,
  OutsidePayment,
  PaymentAction,
  QuoteLine,
  RoutingRule,
  Side,
  Task,
  Vendor,
  Wedding,
  WeddingEvent,
} from "@/domain/types";
import { BadRequest, Forbidden, NotFound } from "./errors";
import { audit, mutate, newId, nowISO, readDB, track, type DB } from "./store";
import type { Viewer } from "./access";

export { BadRequest, Forbidden, NotFound };

const must = <T,>(v: T | undefined, what: string): T => {
  if (!v) throw new NotFound(`${what} not found`);
  return v;
};
const by = (v?: Pick<Viewer, "role" | "name">) => (v ? `${v.role}:${v.name}` : "owner");

// ---------------------------------------------------------------- config
export function configBundle() {
  return { traditions: TRADITIONS, vendorCategories: VENDOR_CATEGORIES, budgetBuckets: BUDGET_BUCKETS, cities: CITIES, marketplace: MARKETPLACE };
}

// ---------------------------------------------------------------- weddings
export function listWeddings() {
  return readDB().weddings;
}

export function createWedding(
  input: { bride?: string; groom?: string; traditionIds: string[]; communityIds: string[]; customTradition?: string },
  opts: { ownerKeyHash?: string } = {},
): Wedding {
  return mutate((db) => {
    const w: Wedding = {
      id: newId("wed"),
      coupleNames: { bride: input.bride?.trim() || "Bride", groom: input.groom?.trim() || "Groom" },
      traditionIds: input.traditionIds?.length ? input.traditionIds : ["custom"],
      communityIds: input.communityIds ?? [],
      customTradition: input.customTradition,
      isDestination: false,
      totalBudget: 2_500_000,
      flexibilityPct: 10,
      budgetSplit: defaultBudgetSplit(),
      fundedBy: "shared",
      approvalLimit: MARKETPLACE.defaultApprovalLimit,
      twoPersonThreshold: MARKETPLACE.twoPersonThreshold,
      payerSplit: { bride: 50, groom: 50, couple: 0 },
      datesDecided: false,
      preferences: {},
      onboardingStep: 2,
      createdAt: nowISO(),
      isDemo: false,
      ownerKeyHash: opts.ownerKeyHash,
      emergency: [
        { label: "National emergency number", phone: "112" },
        { label: "Ambulance", phone: "108" },
      ],
    };
    db.weddings.push(w);
    db.events.push(...buildEvents({ weddingId: w.id, traditionIds: w.traditionIds, communityIds: w.communityIds, peakGuests: 300, newId: () => newId("ev") }));
    audit(db, { weddingId: w.id, actor: "owner", action: "create", entity: "wedding", entityId: w.id });
    track(db, "onboarding_started", { tradition: w.traditionIds.join("+") }, w.id);
    return w;
  });
}

export function getWedding(id: string) {
  const db = readDB();
  const wedding = must(db.weddings.find((w) => w.id === id), "Wedding");
  return {
    wedding,
    events: db.events.filter((e) => e.weddingId === id),
    contacts: db.contacts.filter((c) => c.weddingId === id),
    routing: db.routing.filter((r) => r.weddingId === id),
  };
}

export function updateWedding(id: string, patch: Partial<Wedding> & { rebuildEvents?: boolean; peakGuests?: number; reanchor?: boolean }, viewer?: Viewer) {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === id), "Wedding");
    const { rebuildEvents, peakGuests: peak, reanchor, ...raw } = patch;
    // never let a client set ownership, demo flags or the id
    const { ownerKeyHash: _o, isDemo: _d, id: _i, createdAt: _c, ...rest } = raw as Partial<Wedding>;
    if (rest.payerSplit) {
      const s = rest.payerSplit;
      if (Math.round(s.bride + s.groom + s.couple) !== 100) throw new BadRequest("Who pays must add up to 100%");
    }
    if (rest.totalBudget !== undefined && (!Number.isFinite(rest.totalBudget) || rest.totalBudget < 100_000)) throw new BadRequest("Enter a budget of at least ₹1,00,000");
    const traditionsChanged =
      (rest.traditionIds && rest.traditionIds.join() !== w.traditionIds.join()) || (rest.communityIds && rest.communityIds.join() !== w.communityIds.join());
    const prevStep = w.onboardingStep;
    Object.assign(w, rest, { id: w.id });
    // onboarding progress only moves forward, so "Back" never loses a step
    if (rest.onboardingStep !== undefined) w.onboardingStep = prevStep >= 10 ? 10 : Math.max(prevStep, rest.onboardingStep);
    if (rebuildEvents || traditionsChanged) {
      db.events = db.events.filter((e) => e.weddingId !== id);
      db.events.push(
        ...buildEvents({ weddingId: id, traditionIds: w.traditionIds, communityIds: w.communityIds, weddingCity: w.weddingCity, mainDate: w.mainDate, peakGuests: peak ?? 300, newId: () => newId("ev") }).map((e) => ({ ...e, pincode: w.pincode })),
      );
    } else if (rest.weddingCity || rest.pincode) {
      for (const e of db.events) if (e.weddingId === id) {
        if (rest.weddingCity && !e.city) e.city = rest.weddingCity;
        if (rest.pincode && !e.pincode) e.pincode = rest.pincode;
      }
    }
    if (rest.mainDate) {
      const evs = db.events.filter((e) => e.weddingId === id);
      const ref = buildEvents({ weddingId: id, traditionIds: w.traditionIds, communityIds: w.communityIds, mainDate: rest.mainDate, peakGuests: 0, newId: () => "" });
      for (const e of evs) if (!e.date || reanchor) e.date = ref.find((r) => r.templateKey === e.templateKey)?.date ?? e.date;
    }
    audit(db, { weddingId: id, actor: by(viewer), action: "update", entity: "wedding", entityId: id, detail: Object.keys(rest).join(",") });
    if (rest.onboardingStep) track(db, "onboarding_step_completed", { step: rest.onboardingStep - 1 }, id);
    return w;
  });
}

function cleanEvent(e: Partial<WeddingEvent>, w: Wedding, weddingId: string): WeddingEvent {
  return {
    id: e.id || newId("ev"),
    weddingId,
    templateKey: e.templateKey,
    name: e.name?.trim() || "Custom event",
    enabled: e.enabled ?? true,
    city: e.city || w.weddingCity,
    date: e.date || undefined,
    time: e.time || undefined,
    startTime: e.startTime || undefined,
    endTime: e.endTime || undefined,
    guestsBride: Math.max(0, Number(e.guestsBride) || 0),
    guestsGroom: Math.max(0, Number(e.guestsGroom) || 0),
    venueType: e.venueType || "banquet",
    setting: e.setting || "either",
    timeOfDay: e.timeOfDay || "evening",
    food: e.food || ["veg"],
    vendorCategories: e.vendorCategories ?? ["venue", "caterer", "decorator", "photographer"],
    ritualDifference: e.ritualDifference,
    pincode: e.pincode || w.pincode,
    radiusKm: e.radiusKm,
    venueName: e.venueName,
    dressCode: e.dressCode,
    alcohol: templatesFor(w.traditionIds).some((t) => t.alcoholFree) ? false : e.alcohol,
    hostSide: e.hostSide,
    notes: e.notes,
    blocks: e.blocks,
  };
}

export function replaceEvents(weddingId: string, events: Partial<WeddingEvent>[], viewer?: Viewer) {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
    if (!events.some((e) => e.enabled !== false && (e.templateKey === mainEventKey(w.traditionIds) || !e.templateKey)))
      throw new BadRequest("Keep the main ceremony switched on");
    db.events = db.events.filter((e) => e.weddingId !== weddingId);
    const clean = events.map((e) => cleanEvent(e, w, weddingId));
    db.events.push(...clean);
    const main = clean.find((e) => e.templateKey === mainEventKey(w.traditionIds));
    if (main?.date) w.mainDate = main.date;
    audit(db, { weddingId, actor: by(viewer), action: "replace", entity: "events", entityId: weddingId });
    return clean;
  });
}

/** Edit one event from the Events screen (toggle, times, city, pincode, dress code…). */
export function updateEvent(weddingId: string, eventId: string, patch: Partial<WeddingEvent>, viewer?: Viewer) {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
    const e = must(db.events.find((x) => x.id === eventId && x.weddingId === weddingId), "Event");
    if (patch.enabled === false && e.templateKey === mainEventKey(w.traditionIds)) throw new BadRequest("The main ceremony can't be switched off");
    if (patch.startTime && !/^\d{1,2}:\d{2}$/.test(patch.startTime)) throw new BadRequest("Start time looks wrong; use HH:MM");
    if (patch.endTime && !/^\d{1,2}:\d{2}$/.test(patch.endTime)) throw new BadRequest("End time looks wrong; use HH:MM");
    const { id: _i, weddingId: _w, ...rest } = patch;
    if (templatesFor(w.traditionIds).some((t) => t.alcoholFree)) delete rest.alcohol;
    Object.assign(e, rest);
    if (e.templateKey === mainEventKey(w.traditionIds) && rest.date) w.mainDate = rest.date;
    audit(db, { weddingId, actor: by(viewer), action: patch.enabled !== undefined ? (patch.enabled ? "event_on" : "event_off") : "event_edit", entity: "event", entityId: eventId, detail: e.name });
    if (patch.enabled !== undefined) track(db, "event_toggled", { on: patch.enabled }, weddingId);
    return e;
  });
}

export function addEvent(weddingId: string, input: Partial<WeddingEvent>, viewer?: Viewer) {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
    if (!input.name?.trim()) throw new BadRequest("Give the event a name");
    const e = cleanEvent({ ...input, enabled: true, vendorCategories: input.vendorCategories ?? ["caterer", "decorator", "photographer"] }, w, weddingId);
    db.events.push(e);
    audit(db, { weddingId, actor: by(viewer), action: "event_add", entity: "event", entityId: e.id, detail: e.name });
    track(db, "event_added", {}, weddingId);
    return e;
  });
}

export function replaceContacts(weddingId: string, contacts: Partial<Contact>[], routing: RoutingRule[]) {
  return mutate((db) => {
    must(db.weddings.find((x) => x.id === weddingId), "Wedding");
    if (!contacts.some((c) => c.isPrimary)) throw new BadRequest("A primary contact is mandatory");
    const primary = contacts.find((c) => c.isPrimary)!;
    if (!primary.phone || primary.phone.replace(/\D/g, "").length < 10) throw new BadRequest("The primary contact needs a phone number: vendors call them back");
    const before = db.contacts.filter((c) => c.weddingId === weddingId);
    db.contacts = db.contacts.filter((c) => c.weddingId !== weddingId);
    const idMap = new Map<string, string>();
    const clean = contacts.map<Contact>((c) => {
      const prev = before.find((p) => p.id === c.id);
      const id = c.id && !c.id.startsWith("tmp_") ? c.id : (() => { const nid = newId("ct"); if (c.id) idMap.set(c.id, nid); return nid; })();
      if (c.role !== undefined && !["owner", "primary_contact", "family", "coordinator"].includes(c.role)) throw new BadRequest("Choose a valid wedding role.");
      const role = c.role ?? (c.isOwner ? "owner" : c.isPrimary ? "primary_contact" : prev?.role ?? "family");
      return {
        id,
        weddingId,
        name: c.name?.trim() || "Unnamed",
        phone: c.phone || "",
        whatsapp: c.whatsapp,
        email: c.email,
        side: (c.side as Side) || "both",
        relation: c.relation || "other",
        planningRoles: c.planningRoles || [],
        isPrimary: !!c.isPrimary,
        isOwner: !!c.isOwner,
        role: c.isOwner ? "owner" : c.isPrimary ? "primary_contact" : role === "owner" || role === "primary_contact" ? "family" : role,
        quota: c.quota !== undefined ? Math.max(0, Number(c.quota) || 0) : prev?.quota,
        language: c.language || "en",
        contactHours: c.contactHours,
        inviteKeyHash: prev?.inviteKeyHash,
        joinedAt: prev?.joinedAt,
      };
    });
    db.contacts.push(...clean);
    db.routing = db.routing.filter((r) => r.weddingId !== weddingId);
    db.routing.push(
      ...routing
        .map((r) => ({ ...r, contactId: idMap.get(r.contactId) ?? r.contactId }))
        .filter((r) => clean.some((c) => c.id === r.contactId))
        .map((r) => ({ categoryId: r.categoryId, contactId: r.contactId, weddingId })),
    );
    return clean;
  });
}

/** Store the hash of a member's invite key (the key itself travels only in the link). */
export function setMemberInvite(weddingId: string, contactId: string, keyHash: string, viewer?: Viewer) {
  return mutate((db) => {
    const c = must(db.contacts.find((x) => x.id === contactId && x.weddingId === weddingId), "Member");
    if (roleOf(c) === "owner") throw new BadRequest("Owners already have access on this device");
    c.inviteKeyHash = keyHash;
    audit(db, { weddingId, actor: by(viewer), action: "invite_member", entity: "contact", entityId: contactId, detail: c.name });
    track(db, "family_member_invited", { role: roleOf(c) }, weddingId);
    return c;
  });
}

export function markJoined(weddingId: string, contactId: string) {
  return mutate((db) => {
    const c = db.contacts.find((x) => x.id === contactId && x.weddingId === weddingId);
    if (c && !c.joinedAt) c.joinedAt = nowISO();
  });
}

/**
 * The workspace generator (Part D §28.3). Idempotent: running it again adds what is missing
 * (tasks, menus) and never deletes anything the family has edited or finished.
 */
export function generateWorkspace(weddingId: string, viewer?: Viewer) {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
    const contacts = db.contacts.filter((c) => c.weddingId === weddingId);
    if (!contacts.some((c) => c.isPrimary)) throw new BadRequest("Add a primary contact (step 6) before creating your plan");
    const events = db.events.filter((e) => e.weddingId === weddingId);
    if (!events.some((e) => e.enabled)) throw new BadRequest("Switch on at least the main ceremony (step 5)");
    const decisions = db.decisions.filter((d) => d.weddingId === weddingId);
    const existing = db.tasks.filter((t) => t.weddingId === weddingId);
    const today = todayISO();
    const fresh = generateTasks({ weddingId, traditionIds: w.traditionIds, applicable: applicableCategories(events, decisions), mainDate: w.mainDate, today, newId: () => newId("tk") });
    const routing = db.routing.filter((r) => r.weddingId === weddingId);
    const primary = contacts.find((c) => c.isPrimary);
    let added = 0;
    for (const t of fresh) {
      if (existing.some((x) => x.templateKey === t.templateKey)) continue;
      t.ownerContactId = routing.find((r) => r.categoryId === t.category)?.contactId ?? (categoryById(t.category) ? primary?.id : undefined);
      db.tasks.push(t);
      added++;
    }
    // Date still open: a consultation task with the officiant (Part D §28.3.2).
    if (!w.mainDate && !existing.some((t) => t.templateKey === "date_consultation")) {
      db.tasks.push({ id: newId("tk"), weddingId, templateKey: "date_consultation", title: `Book a consultation with the ${templatesFor(w.traditionIds)[0].officiantLabel.toLowerCase()} to fix the dates`, category: "officiant", dueDate: addDays(today, 14), dependsOn: [], status: "todo", priority: "high" });
    }
    w.compressed = !!w.mainDate && daysBetween(today, w.mainDate) < 300;
    // Menu shells per catered event, with the community's template suggested.
    const alcoholFree = templatesFor(w.traditionIds).some((t) => t.alcoholFree);
    for (const e of events.filter((x) => x.enabled && x.vendorCategories.includes("caterer"))) {
      if (db.menus.some((m) => m.eventId === e.id)) continue;
      const templateId = defaultMenuTemplate(w.traditionIds, w.communityIds, e.templateKey);
      db.menus.push({ id: newId("mn"), weddingId, eventId: e.id, templateId, itemIds: templateId ? [...MENU_TEMPLATES[templateId].items] : [], wastagePct: MENU_COSTS.defaultWastagePct, unconfirmedPct: MENU_COSTS.defaultUnconfirmedPct, staffMeals: 20, bar: alcoholFree ? "none" : e.alcohol ? "bar" : "none", versions: [], comments: [] });
    }
    const first = w.onboardingStep < 10;
    w.onboardingStep = 10;
    audit(db, { weddingId, actor: by(viewer), action: "finish_onboarding", entity: "wedding", entityId: weddingId, detail: `${added} tasks` });
    if (first) {
      const guests = events.reduce((m, e) => Math.max(m, e.guestsBride + e.guestsGroom), 0);
      track(db, "onboarding_completed", { tradition: w.traditionIds.join("+"), city: w.weddingCity, budget_band: w.totalBudget < 2_000_000 ? "<20L" : w.totalBudget < 5_000_000 ? "20-50L" : "50L+", guest_band: guests < 150 ? "<150" : guests < 400 ? "150-400" : "400+", date_decided: !!w.mainDate }, weddingId);
    }
    return { wedding: w, tasksAdded: added };
  });
}

/** Kept for the existing route and tests: finishing onboarding runs the generator. */
export function finishOnboarding(weddingId: string, viewer?: Viewer) {
  return generateWorkspace(weddingId, viewer).wedding;
}

/** Who should a vendor call for this category? Routing rule, else the primary contact. */
export function routeContact(db: DB, weddingId: string, categoryId: string): Contact | undefined {
  const rule = db.routing.find((r) => r.weddingId === weddingId && r.categoryId === categoryId);
  const contacts = db.contacts.filter((c) => c.weddingId === weddingId);
  return contacts.find((c) => c.id === rule?.contactId) ?? contacts.find((c) => c.isPrimary) ?? contacts[0];
}

// ---------------------------------------------------------------- state / dashboard
export function peakGuests(events: WeddingEvent[]) {
  return Math.max(0, ...events.filter((e) => e.enabled).map((e) => e.guestsBride + e.guestsGroom));
}

export function weddingState(id: string) {
  const db = readDB();
  const wedding = must(db.weddings.find((w) => w.id === id), "Wedding");
  const events = db.events.filter((e) => e.weddingId === id).sort((a, b) => `${a.date ?? "9"}${a.startTime ?? ""}`.localeCompare(`${b.date ?? "9"}${b.startTime ?? ""}`));
  const bookings = db.bookings.filter((b) => b.weddingId === id);
  const decisions = db.decisions.filter((d) => d.weddingId === id);
  const paymentRequests = db.paymentRequests.filter((p) => p.weddingId === id);
  const outsidePayments = db.outsidePayments.filter((p) => p.weddingId === id);
  const leads = db.leads.filter((l) => l.weddingId === id);
  const guests = db.guests.filter((g) => g.weddingId === id);
  const approvedGuests = guests.filter((g) => g.approval !== "pending");
  const invites = db.invites.filter((i) => i.weddingId === id);
  const tasks = db.tasks.filter((t) => t.weddingId === id);
  const contacts = db.contacts.filter((c) => c.weddingId === id);
  const menus = db.menus.filter((m) => m.weddingId === id);
  const hotels = db.hotels.filter((h) => h.weddingId === id);
  const vendorsById = new Map(db.vendors.map((v) => [v.id, v]));
  const today = todayISO();

  const progress = computeProgress(events, bookings, decisions);
  const budget = computeBudget({ totalBudget: wedding.totalBudget, flexibilityPct: wedding.flexibilityPct, budgetSplit: wedding.budgetSplit, bookings, decisions, paymentRequests, outsidePayments });
  const enabled = events.filter((e) => e.enabled);
  const headcounts = enabled.map((e) => headcount(e, approvedGuests, invites));
  const peak = peakGuests(events);
  const city = wedding.weddingCity;

  const bookedShareOnDate: Record<string, number> = {};
  const openInBudget: Record<string, number> = {};
  if (wedding.isDemo) {
    for (const cat of progress.pending) {
      const local = db.vendors.filter((v) => v.categoryId === cat && city && v.serviceCities.includes(city));
      if (!local.length) continue;
      if (wedding.mainDate) bookedShareOnDate[cat] = local.filter((v) => v.blockedDates.includes(wedding.mainDate!)).length / local.length;
      const planned = plannedAmount(wedding.totalBudget, wedding.budgetSplit[bucketForCategory(cat)] ?? 0);
      openInBudget[cat] = local.filter((v) => v.verified && (!wedding.mainDate || !v.blockedDates.includes(wedding.mainDate)) && estimateCost(v, peak).min <= planned).length;
    }
  }

  const states = db.suggestionStates.filter((s) => s.weddingId === id);
  const now = nowShifted();
  const suggestions = computeSuggestions({ now, today, wedding, events, progress, budget, bookings, leads, vendorsById, paymentRequests, headcounts, bookedShareOnDate, openInBudget, states });

  const finalizedSet = new Set([...progress.finalized, ...progress.optionalFinalized]);
  const notNeeded = new Set(decisions.filter((d) => d.decision === "not_needed").map((d) => d.categoryId));
  const openTasks = tasks.filter((t) => t.status !== "done").sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));
  const contactById = new Map(contacts.map((c) => [c.id, c]));

  // Your next three moves (Part D §30.3): ranked nudges first, then the earliest open tasks.
  const nextMoves = [
    ...suggestions.filter((s) => s.severity === "critical" || s.severity === "warning").map((s) => ({ key: s.key, title: s.title, why: s.body, href: s.href, due: undefined as string | undefined, owner: undefined as Contact | undefined, kind: "nudge" as const })),
    ...openTasks.map((t) => ({ key: t.id, title: t.title, why: t.dueDate && t.dueDate < today ? "Overdue" : t.dueDate ? `Due ${t.dueDate}` : "No date yet", href: `/w/${id}/checklist`, due: t.dueDate, owner: t.ownerContactId ? contactById.get(t.ownerContactId) : undefined, kind: "task" as const })),
  ].slice(0, 3);
  const nextActions = nextMoves.map((m) => ({ title: m.title, href: m.href, kind: m.kind, due: m.due }));

  const bookingSide = new Map(bookings.map((b) => [b.id, b.paidBySide]));
  const sidePayments = [
    ...paymentRequests.filter((p) => p.payment && p.status !== "refunded").map((p) => ({ amount: p.amount, side: bookingSide.get(p.bookingId) ?? ("both" as Side) })),
    ...outsidePayments.map((p) => ({ amount: p.amount, side: p.paidBySide })),
  ];
  const split = wedding.payerSplit ?? { bride: 50, groom: 50, couple: 0 };
  const brideShare = split.bride + split.groom > 0 ? Math.round((split.bride / (split.bride + split.groom)) * 100) : 50;

  // Capacity gap meter (Part A §5.3): planned vs invited vs confirmed per event.
  const capacity = enabled.map((e) => {
    const h = headcounts.find((x) => x.eventId === e.id)!;
    const venueBooking = bookings.find((b) => b.categoryId === "venue" && b.status !== "cancelled");
    const venueCap = venueBooking ? vendorsById.get(venueBooking.vendorId)?.capacityMax : undefined;
    return { eventId: e.id, name: e.name, planned: h.planned, invited: h.invitedHeads, confirmed: h.confirmedHeads, pending: h.pending, venueCapacity: venueCap };
  });

  // Stay: rooms needed per night, from guests who need a room (replaces "guest-nights").
  const households = householdsNeedingStay(approvedGuests, wedding.mainDate);
  const grid = demandGrid(households, hotels, db.allocations.filter((a) => a.weddingId === id));
  const roomsPeak = grid.reduce((m, r) => Math.max(m, r.demand), 0);
  const shortNight = grid.filter((r) => r.short > 0).sort((a, b) => b.short - a.short)[0];

  // Menus: plates and cost for each catered event, all from RSVPs.
  const priceIndex = cityById(wedding.weddingCity)?.priceIndex ?? 1;
  const menuSummaries = menus
    .map((m) => {
      const e = enabled.find((x) => x.id === m.eventId);
      if (!e) return undefined;
      const plates = plateCount(e, approvedGuests, invites, m);
      return { menuId: m.id, eventId: e.id, eventName: e.name, plates, cost: menuCost(m, plates, priceIndex), frozen: !!m.frozen };
    })
    .filter(Boolean) as { menuId: string; eventId: string; eventName: string; plates: ReturnType<typeof plateCount>; cost: ReturnType<typeof menuCost>; frozen: boolean }[];

  const checks = checkEvents(events, { traditionIds: wedding.traditionIds, today, muslim: wedding.traditionIds.includes("muslim") });
  const daysToGo = wedding.mainDate ? daysBetween(today, wedding.mainDate) : undefined;
  const invitedPeople = approvedGuests.reduce((s, g) => s + 1 + g.plusOnes, 0);
  const main = enabled.find((e) => e.templateKey === mainEventKey(wedding.traditionIds));
  const mainHead = main ? headcounts.find((h) => h.eventId === main.id) : undefined;

  // Risk strip: the single most urgent thing, only when there is one.
  const critical = suggestions.find((s) => s.severity === "critical");
  const risk = critical
    ? { text: critical.title, href: critical.href, action: critical.actionLabel ?? "Fix" }
    : shortNight && daysToGo !== undefined && daysToGo < 90
      ? { text: `Short by ${shortNight.short} rooms on ${shortNight.night}. Block more rooms or ask guests to share.`, href: `/w/${id}/stay`, action: "Plan rooms" }
      : undefined;

  return {
    wedding,
    events,
    contacts,
    progress,
    budget,
    settlement: settleSides(sidePayments, brideShare),
    daysToGo,
    suggestions,
    nextActions,
    nextMoves,
    risk,
    checks,
    capacity,
    stay: { households: households.length, people: households.reduce((s, h) => s + h.people, 0), roomsPeak, grid, shortNight },
    menus: menuSummaries,
    upcomingPayments: paymentRequests.filter((p) => p.status === "requested" || p.status === "approved").map((p) => ({ ...p, vendor: vendorsById.get(p.vendorId) })),
    headcounts,
    rsvp: {
      guests: approvedGuests.length,
      pendingApproval: guests.length - approvedGuests.length,
      invitedHeads: invitedPeople,
      confirmedHeads: mainHead?.confirmedHeads ?? headcounts.reduce((m, h) => Math.max(m, h.confirmedHeads), 0),
      mainInvited: mainHead?.invitedHeads ?? invitedPeople,
    },
    eventCards: enabled.map((e) => ({ event: e, progress: eventProgress(e, finalizedSet, notNeeded), headcount: headcounts.find((h) => h.eventId === e.id)! })),
    leads: leads.map((l) => ({ ...l, vendor: vendorsById.get(l.vendorId) })),
    bookings: bookings.map((b) => ({ ...b, vendor: vendorsById.get(b.vendorId) })),
    decisions,
    outsidePayments,
    tasks,
    peakGuests: peak,
    recent: db.audit.filter((a) => a.weddingId === id).slice(-8).reverse(),
  };
}
export type WeddingState = ReturnType<typeof weddingState>;

export function setSuggestionState(weddingId: string, key: string, action: "dismiss" | "snooze") {
  return mutate((db) => {
    db.suggestionStates = db.suggestionStates.filter((s) => !(s.weddingId === weddingId && s.key === key));
    db.suggestionStates.push(action === "dismiss" ? { weddingId, key, dismissed: true } : { weddingId, key, snoozedUntil: new Date(Date.now() + 3 * 86_400_000).toISOString() });
    track(db, action === "dismiss" ? "nudge_dismissed" : "nudge_snoozed", {}, weddingId);
  });
}

// ---------------------------------------------------------------- vendors (sample marketplace)
export interface VendorQuery {
  category?: string;
  city?: string;
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  date?: string;
  guests?: number;
  style?: string;
  tradition?: string;
  food?: string;
  verifiedOnly?: boolean;
  sort?: "relevance" | "price" | "rating";
  budget?: number;
}

export function searchVendors(query: VendorQuery) {
  const db = readDB();
  const guests = query.guests ?? 200;
  const filter = (useCity: boolean) =>
    db.vendors.filter((v) => {
      if (query.category && v.categoryId !== query.category) return false;
      if (useCity && query.city && !v.serviceCities.includes(query.city)) return false;
      if (query.q && !`${v.name} ${v.about}`.toLowerCase().includes(query.q.toLowerCase())) return false;
      if (query.minRating && v.rating < query.minRating) return false;
      if (query.date && v.blockedDates.includes(query.date)) return false;
      if (query.verifiedOnly && !v.verified) return false;
      if (query.style && !v.styles.includes(query.style)) return false;
      const a = v.attrs as Record<string, unknown>;
      if (query.tradition && v.categoryId === "officiant" && a.tradition && !query.tradition.split(",").includes(a.tradition as string)) return false;
      if (query.food === "halal" && v.categoryId === "caterer" && !a.halal) return false;
      if (query.food === "jain" && v.categoryId === "caterer" && !a.jain) return false;
      if (v.categoryId === "venue" && v.capacityMax && query.guests && v.capacityMax < query.guests) return false;
      const est = estimateCost(v, guests);
      if (query.minPrice && est.max < query.minPrice) return false;
      if (query.maxPrice && est.min > query.maxPrice) return false;
      return true;
    });
  let results = filter(true);
  const cityFallback = results.length === 0 && !!query.city;
  if (cityFallback) results = filter(false);
  const score = (v: Vendor) => {
    const est = estimateCost(v, guests);
    const fit = query.budget ? (est.min <= query.budget ? 15 : -10) : 0;
    return v.rating * 20 + (v.verified ? 10 : 0) + (v.featured ? 6 : 0) + fit - v.responseHours / 3;
  };
  const sorted = [...results].sort((a, b) => (query.sort === "price" ? a.priceMin - b.priceMin : query.sort === "rating" ? b.rating - a.rating || b.reviewCount - a.reviewCount : score(b) - score(a)));
  return { vendors: sorted.map((v) => ({ ...v, estimate: estimateCost(v, guests) })), cityFallback, total: sorted.length };
}

export function getVendor(id: string) {
  return must(readDB().vendors.find((v) => v.id === id), "Vendor");
}

// Finalizing a vendor completes its booking task(s); un-finalizing reopens them (Part A §1.2).
const BOOKING_TASKS: Record<string, string[]> = {
  venue: ["book_venue"], caterer: ["book_caterer"], decorator: ["book_decorator"], photographer: ["book_photographer"], makeup: ["book_makeup"],
  officiant: ["book_pandit_muhurat", "book_maulvi", "book_officiant"], mehendi: ["book_mehendi"], dj_sound: ["book_entertainment"], guest_stay: ["room_block"],
  local_transport: ["local_transport"], attire: ["outfits_order"], return_gifts: ["return_gifts"], invitations: ["invites_print"], band_baraat: ["ghodi_booking"], planner: ["book_planner"],
};
function syncBookingTasks(db: DB, weddingId: string, categoryId: string, finalized: boolean) {
  const keys = BOOKING_TASKS[categoryId] ?? [];
  for (const t of db.tasks) {
    if (t.weddingId !== weddingId || !keys.includes(t.templateKey ?? "")) continue;
    if (finalized && t.status !== "done") Object.assign(t, { status: "done", autoCompletedBy: "vendor finalized" });
    else if (!finalized && t.autoCompletedBy) Object.assign(t, { status: "todo", autoCompletedBy: undefined });
  }
}

export function setDecision(weddingId: string, categoryId: string, input: Partial<FinalizedVendorRecord> & { decision: Decision }, viewer?: Viewer) {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
    if (!categoryById(categoryId)) throw new BadRequest("Unknown category");
    const amount = Number(input.contractAmount) || 0;
    if (viewer && viewer.role !== "owner" && input.decision === "yes" && amount > w.approvalLimit)
      throw new Forbidden(`Above your limit: amounts over ₹${w.approvalLimit.toLocaleString("en-IN")} need the couple to finalize.`);
    if (viewer && !allows(viewer, "vendors.finalize") && (input.decision === "yes" || db.decisions.some(d => d.weddingId === weddingId && d.categoryId === categoryId && d.decision === "yes")))
      throw new Forbidden("You cannot change a finalized vendor.");
    db.decisions = db.decisions.filter((d) => !(d.weddingId === weddingId && d.categoryId === categoryId));
    const rec: FinalizedVendorRecord = {
      weddingId,
      categoryId,
      decision: input.decision,
      vendorName: input.vendorName,
      contact: input.contact,
      contractAmount: input.decision === "yes" ? amount || undefined : undefined,
      advancePaid: input.decision === "yes" ? Number(input.advancePaid) || undefined : undefined,
      paymentDates: input.paymentDates,
      paidBySide: input.paidBySide,
      updatedAt: nowISO(),
    };
    db.decisions.push(rec);
    // An advance entered here is real money: it goes into the outside-payments ledger once.
    if (rec.advancePaid && !db.outsidePayments.some((p) => p.weddingId === weddingId && p.categoryId === categoryId && p.note === "Advance (from vendor decision)"))
      db.outsidePayments.push({ id: newId("op"), weddingId, categoryId, vendorName: rec.vendorName ?? categoryById(categoryId)!.label, amount: rec.advancePaid, mode: "bank", paidOn: todayISO(), paidBySide: rec.paidBySide ?? "both", note: "Advance (from vendor decision)", loggedBy: viewer?.name ?? "Couple", createdAt: nowISO() });
    const bookedOnPlatform = db.bookings.some((b) => b.weddingId === weddingId && b.categoryId === categoryId && b.status !== "cancelled");
    syncBookingTasks(db, weddingId, categoryId, input.decision === "yes" || bookedOnPlatform);
    audit(db, { weddingId, actor: by(viewer), action: `decision:${input.decision}`, entity: "category", entityId: categoryId });
    if (input.decision === "yes") track(db, "vendor_finalized", { category: categoryId, platform: false }, weddingId);
    return rec;
  });
}

// ---------------------------------------------------------------- leads
export function createLead(input: {
  weddingId: string;
  vendorId: string;
  eventIds: string[];
  date?: string;
  guestCount: number;
  budgetMin: number;
  budgetMax: number;
  notes?: string;
  callbackDate?: string;
  callbackWindow?: string;
  callContactId?: string;
  consent: boolean;
}, viewer?: Viewer): Lead {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === input.weddingId), "Wedding");
    if (!w.isDemo) throw new BadRequest("Sample vendors only exist in the demo weddings. Use public listings or add your own vendor.");
    const vendor = must(db.vendors.find((v) => v.id === input.vendorId), "Vendor");
    validateNewLead({ consent: input.consent, vendor, existingLeads: db.leads, weddingId: w.id, date: input.date, requireVerified: MARKETPLACE.requireVerifiedForLeads });
    const callContact = db.contacts.find((c) => c.id === input.callContactId && c.weddingId === w.id) ?? routeContact(db, w.id, vendor.categoryId);
    if (!callContact) throw new BadRequest("Add a primary contact before sharing your details");
    const createdAt = nowISO();
    const consentId = newId("cs");
    db.consents.push({ id: consentId, weddingId: w.id, subjectId: callContact.id, purpose: "lead_share", text: `Share ${callContact.name}'s name and phone with ${vendor.name} so they can call back about this enquiry.`, givenAt: createdAt });
    const lead: Lead = {
      id: newId("ld"),
      weddingId: w.id,
      vendorId: vendor.id,
      categoryId: vendor.categoryId,
      eventIds: input.eventIds,
      date: input.date,
      guestCount: input.guestCount,
      budgetMin: input.budgetMin,
      budgetMax: input.budgetMax,
      notes: input.notes,
      callbackDate: input.callbackDate,
      callbackWindow: input.callbackWindow,
      callContactId: callContact.id,
      consentId,
      status: "sent",
      slaDueAt: slaDue(createdAt, MARKETPLACE.leadSlaHours),
      createdAt,
      history: [{ from: null, to: "sent", by: by(viewer), at: createdAt }],
    };
    db.leads.push(lead);
    if (!db.decisions.some((d) => d.weddingId === w.id && d.categoryId === vendor.categoryId)) db.decisions.push({ weddingId: w.id, categoryId: vendor.categoryId, decision: "looking", updatedAt: createdAt });
    audit(db, { weddingId: w.id, actor: by(viewer), action: "create_lead", entity: "lead", entityId: lead.id, detail: vendor.name });
    track(db, "lead_shared", { category: vendor.categoryId }, w.id);
    return lead;
  });
}

export function listLeads(filter: { weddingId?: string; vendorId?: string }) {
  return readDB()
    .leads.filter((l) => (!filter.weddingId || l.weddingId === filter.weddingId) && (!filter.vendorId || l.vendorId === filter.vendorId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function transitionLead(id: string, to: LeadStatus, actor: string, note?: string) {
  return mutate((db) => {
    const lead = must(db.leads.find((l) => l.id === id), "Lead");
    if (!canTransitionLead(lead.status, to)) throw new LeadError("illegal_transition", `Cannot move a lead from ${lead.status} to ${to}`);
    lead.history.push({ from: lead.status, to, by: actor, at: nowISO(), note });
    lead.status = to;
    audit(db, { weddingId: lead.weddingId, actor, action: `lead:${to}`, entity: "lead", entityId: id });
    if (actor.startsWith("vendor") && (to === "seen" || to === "called")) track(db, to === "seen" ? "lead_viewed" : "lead_responded", { minutes: Math.round((Date.now() - new Date(lead.createdAt).getTime()) / 60000) }, lead.weddingId);
    return lead;
  });
}

// ---------------------------------------------------------------- quotes, counter-offers, bookings
export function createQuote(input: { leadId: string; items: QuoteLine[]; gstPct?: number; validDays?: number; by?: string; note?: string }) {
  return mutate((db) => {
    const lead = must(db.leads.find((l) => l.id === input.leadId), "Lead");
    if (!isOpen(lead)) throw new BadRequest("Lead is closed");
    const items = input.items.filter((i) => i.label && i.qty > 0 && i.unitPrice >= 0);
    if (!items.length) throw new BadRequest("Add at least one line item");
    for (const q of db.quotes) if (q.leadId === lead.id && q.status === "sent") q.status = "declined"; // superseded by the new version
    const version = db.quotes.filter((q) => q.leadId === lead.id).length + 1;
    const quote = { id: newId("qt"), leadId: lead.id, weddingId: lead.weddingId, vendorId: lead.vendorId, items, gstPct: input.gstPct ?? 18, validUntil: addDays(todayISO(), input.validDays ?? 14), status: "sent" as const, createdAt: nowISO(), version, note: input.note };
    db.quotes.push(quote);
    if (canTransitionLead(lead.status, "quote_shared")) {
      lead.history.push({ from: lead.status, to: "quote_shared", by: input.by ?? "vendor", at: nowISO() });
      lead.status = "quote_shared";
    }
    audit(db, { weddingId: lead.weddingId, actor: "vendor", action: "create_quote", entity: "quote", entityId: quote.id });
    track(db, "quote_received", {}, lead.weddingId);
    return quote;
  });
}

/** Bargaining is part of the culture (Part A §5.6): the couple proposes a total, the vendor revises. */
export function counterOffer(quoteId: string, amount: number, note: string | undefined, viewer?: Viewer) {
  return mutate((db) => {
    const q = must(db.quotes.find((x) => x.id === quoteId), "Quote");
    if (q.status !== "sent") throw new BadRequest("Only an open quote can be countered");
    if (!(amount > 0)) throw new BadRequest("Enter the total you'd like to pay");
    const lead = must(db.leads.find((l) => l.id === q.leadId), "Lead");
    lead.history.push({ from: lead.status, to: lead.status, by: by(viewer), at: nowISO(), note: `Counter-offer: ₹${Math.round(amount).toLocaleString("en-IN")} all-in${note ? `. ${note}` : ""}` });
    q.counter = { amount: Math.round(amount), note, at: nowISO(), by: viewer?.name ?? "Couple" };
    audit(db, { weddingId: q.weddingId, actor: by(viewer), action: "counter_offer", entity: "quote", entityId: q.id, detail: `₹${Math.round(amount).toLocaleString("en-IN")}` });
    return q;
  });
}

export function listQuotes(filter: { weddingId?: string; vendorId?: string; leadId?: string }) {
  return readDB()
    .quotes.filter((q) => (!filter.weddingId || q.weddingId === filter.weddingId) && (!filter.vendorId || q.vendorId === filter.vendorId) && (!filter.leadId || q.leadId === filter.leadId))
    .map((q) => ({ ...q, totals: quoteTotals(q) }));
}

export function acceptQuote(quoteId: string, paidBySide: Side = "both", viewer?: Viewer) {
  return mutate((db) => {
    const quote = must(db.quotes.find((q) => q.id === quoteId), "Quote");
    if (quote.status !== "sent") throw new BadRequest(`Quote is already ${quote.status}`);
    const lead = must(db.leads.find((l) => l.id === quote.leadId), "Lead");
    const vendor = must(db.vendors.find((v) => v.id === quote.vendorId), "Vendor");
    const wedding = must(db.weddings.find((w) => w.id === quote.weddingId), "Wedding");
    const { total } = quoteTotals(quote);
    if (viewer && viewer.role !== "owner" && total > wedding.approvalLimit) throw new Forbidden(`This quote is above your ₹${wedding.approvalLimit.toLocaleString("en-IN")} limit. Ask the couple to accept it.`);
    const date = lead.date ?? wedding.mainDate;
    if (date && vendor.blockedDates.includes(date)) throw new BadRequest("Vendor is no longer available on this date");
    const ms = MARKETPLACE.defaultMilestones;
    const anchor = wedding.mainDate ?? addDays(todayISO(), 90);
    const booking = {
      id: newId("bk"),
      weddingId: wedding.id,
      vendorId: vendor.id,
      categoryId: vendor.categoryId,
      quoteId: quote.id,
      contractAmount: total,
      milestones: ms.map((m) => ({ label: m.label, pct: m.pct, dueDate: m.dueOffsetDays === 0 ? todayISO() : addDays(anchor, m.dueOffsetDays) })),
      status: "confirmed" as const,
      paidBySide,
      createdAt: nowISO(),
    };
    db.bookings.push(booking);
    quote.status = "accepted";
    for (const q of db.quotes) if (q.leadId === lead.id && q.id !== quote.id && q.status === "sent") q.status = "declined";
    lead.history.push({ from: lead.status, to: "booked", by: by(viewer), at: nowISO() });
    lead.status = "booked";
    if (date && !vendor.blockedDates.includes(date)) vendor.blockedDates.push(date); // availability sync: no double booking
    db.decisions = db.decisions.filter((d) => !(d.weddingId === wedding.id && d.categoryId === vendor.categoryId && d.decision !== "yes"));
    syncBookingTasks(db, wedding.id, vendor.categoryId, true);
    audit(db, { weddingId: wedding.id, actor: by(viewer), action: "accept_quote", entity: "booking", entityId: booking.id, detail: `${vendor.name} ₹${total}` });
    track(db, "quote_accepted", { category: vendor.categoryId }, wedding.id);
    track(db, "vendor_finalized", { category: vendor.categoryId, platform: true }, wedding.id);
    return booking;
  });
}

export function listBookings(filter: { weddingId?: string; vendorId?: string }) {
  return readDB().bookings.filter((b) => (!filter.weddingId || b.weddingId === filter.weddingId) && (!filter.vendorId || b.vendorId === filter.vendorId));
}

// ---------------------------------------------------------------- payments (test mode) and the outside ledger
export const PAYMENTS_MODE = (process.env.PAYMENTS_MODE as "simulated" | "tracker" | "live" | undefined) ?? (MARKETPLACE.paymentsMode as "simulated");

export function createPaymentRequest(input: { bookingId: string; milestoneIndex: number }) {
  return mutate((db) => {
    const booking = must(db.bookings.find((b) => b.id === input.bookingId), "Booking");
    const m = booking.milestones[input.milestoneIndex];
    if (!m) throw new BadRequest("Unknown milestone");
    if (db.paymentRequests.find((p) => p.bookingId === booking.id && p.milestoneLabel === m.label && !["rejected", "cancelled", "refunded"].includes(p.status))) throw new BadRequest("A request for this milestone already exists");
    const amounts = milestoneAmounts(booking.contractAmount, booking.milestones.map((x) => x.pct));
    const pr = {
      id: newId("pr"),
      weddingId: booking.weddingId,
      bookingId: booking.id,
      vendorId: booking.vendorId,
      milestoneLabel: m.label,
      amount: amounts[input.milestoneIndex],
      dueDate: m.dueDate,
      status: "requested" as const,
      simulated: PAYMENTS_MODE !== "live",
      approvals: [],
      history: [{ from: null, to: "requested" as const, by: "vendor", at: nowISO() }],
      createdAt: nowISO(),
    };
    db.paymentRequests.push(pr);
    audit(db, { weddingId: booking.weddingId, actor: "vendor", action: "payment_request", entity: "payment_request", entityId: pr.id });
    return pr;
  });
}

export function listPaymentRequests(filter: { weddingId?: string; vendorId?: string }) {
  const db = readDB();
  const vendors = new Map(db.vendors.map((v) => [v.id, v]));
  return db.paymentRequests
    .filter((p) => (!filter.weddingId || p.weddingId === filter.weddingId) && (!filter.vendorId || p.vendorId === filter.vendorId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((p) => ({ ...p, vendorName: vendors.get(p.vendorId)?.name ?? "Vendor", stillNeeded: p.status === "requested" ? approvalStillNeeded(p.amount, (p.approvals ?? []).map((a) => ({ by: a.by, role: a.role ?? "owner" })), { approvalLimit: db.weddings.find((w) => w.id === p.weddingId)?.approvalLimit ?? 100_000, twoPersonThreshold: db.weddings.find((w) => w.id === p.weddingId)?.twoPersonThreshold }) : null }));
}

/**
 * Payment actions. In test mode the "pay" step goes through a fake checkout: outcome "fail"
 * records a failed attempt and leaves the payment approved so the family can retry.
 */
export function paymentAction(id: string, action: PaymentAction, actor: Actor, method?: "upi" | "card" | "netbanking" | "emi", outcome: "succeed" | "fail" = "succeed") {
  return mutate((db) => {
    const idx = db.paymentRequests.findIndex((p) => p.id === id);
    if (idx < 0) throw new NotFound("Payment request not found");
    const pr = db.paymentRequests[idx];
    const wedding = must(db.weddings.find((w) => w.id === pr.weddingId), "Wedding");
    if (action === "pay" && outcome === "fail") {
      if (pr.status !== "approved") throw new BadRequest("Approve the payment first");
      pr.history.push({ from: pr.status, to: pr.status, by: `${actor.role}:${actor.name}`, at: nowISO(), note: `Test checkout failed (${method ?? "upi"}). Nothing was charged; try again.` });
      audit(db, { weddingId: pr.weddingId, actor: `${actor.role}:${actor.name}`, action: "payment:failed", entity: "payment_request", entityId: id });
      return pr;
    }
    const next = transitionPayment(pr, action, actor, {
      now: nowISO(),
      approvalLimit: wedding.approvalLimit,
      twoPersonThreshold: wedding.twoPersonThreshold,
      commissionPct: MARKETPLACE.commissionPct,
      transactionFeePct: MARKETPLACE.transactionFeePct,
      gstOnFeesPct: MARKETPLACE.gstOnFeesPct,
      method,
      gatewayRef: method ? `test_${method}_${Date.now()}` : undefined,
      note: action === "pay" && pr.simulated ? "Test payment: no real money moved" : undefined,
    });
    if (next.payment && pr.simulated) next.payment.receiptNo = next.payment.receiptNo.replace("RCPT", "TEST-RCPT");
    db.paymentRequests[idx] = next;
    audit(db, { weddingId: pr.weddingId, actor: `${actor.role}:${actor.name}`, action: `payment:${action}`, entity: "payment_request", entityId: id });
    if (action === "approve" && next.status === "approved") track(db, "payment_approved", { simulated: !!pr.simulated }, pr.weddingId);
    if (action === "pay") track(db, "payment_logged", { mode: "platform", simulated: !!pr.simulated }, pr.weddingId);
    if (action === "dispute") track(db, "dispute_opened", { simulated: !!pr.simulated }, pr.weddingId);
    if (action === "pay" && next.status === "paid_held") {
      const booking = db.bookings.find((b) => b.id === pr.bookingId);
      for (const t of db.tasks) if (t.weddingId === pr.weddingId && t.status !== "done" && t.category === booking?.categoryId && t.templateKey?.startsWith("pay_")) Object.assign(t, { status: "done", autoCompletedBy: "payment made" });
    }
    return next;
  });
}

/** Resolve the acting person for a role (tests and the vendor/admin portals). */
export function actorFor(weddingId: string, role: Actor["role"], contactId?: string): Actor {
  const contacts = readDB().contacts.filter((c) => c.weddingId === weddingId);
  const pickC = contacts.find((c) => c.id === contactId) ?? (role === "owner" ? contacts.find((c) => roleOf(c) === "owner") : role === "primary_contact" ? contacts.find((c) => c.isPrimary) : undefined);
  return pickC ? { role, name: pickC.name, contactId: pickC.id } : { role, name: role === "owner" ? "Couple" : role };
}

export function viewerActor(v: Viewer): Actor {
  return { role: v.role, name: v.name, contactId: v.contactId };
}

export function logOutsidePayment(weddingId: string, input: Partial<OutsidePayment>, viewer?: Viewer) {
  return mutate((db) => {
    must(db.weddings.find((w) => w.id === weddingId), "Wedding");
    const amount = Math.round(Number(input.amount));
    if (!(amount > 0)) throw new BadRequest("Enter the amount paid");
    if (!input.vendorName?.trim()) throw new BadRequest("Who was paid?");
    const mode = input.mode ?? "cash";
    if (!["cash", "upi", "bank", "cheque"].includes(mode)) throw new BadRequest("Choose cash, UPI, bank transfer or cheque");
    const op: OutsidePayment = {
      id: newId("op"),
      weddingId,
      categoryId: input.categoryId && categoryById(input.categoryId) ? input.categoryId : undefined,
      vendorName: input.vendorName.trim(),
      amount,
      mode,
      paidOn: input.paidOn || todayISO(),
      paidBySide: input.paidBySide ?? "both",
      note: input.note?.slice(0, 300),
      receiptRef: input.receiptRef?.slice(0, 200),
      loggedBy: viewer?.name ?? "Couple",
      createdAt: nowISO(),
    };
    db.outsidePayments.push(op);
    audit(db, { weddingId, actor: by(viewer), action: "outside_payment", entity: "payment", entityId: op.id, detail: `₹${amount.toLocaleString("en-IN")} ${mode} to ${op.vendorName}` });
    track(db, "payment_logged", { mode, simulated: false }, weddingId);
    return op;
  });
}

export function confirmOutsidePayment(weddingId: string, id: string, viewer?: Viewer) {
  return mutate((db) => {
    const op = must(db.outsidePayments.find((p) => p.id === id && p.weddingId === weddingId), "Payment");
    op.vendorConfirmed = true;
    audit(db, { weddingId, actor: by(viewer), action: "outside_payment_confirmed", entity: "payment", entityId: id });
    return op;
  });
}

export function deleteOutsidePayment(weddingId: string, id: string) {
  return mutate((db) => {
    db.outsidePayments = db.outsidePayments.filter((p) => !(p.id === id && p.weddingId === weddingId));
  });
}

// ---------------------------------------------------------------- guests, quotas, RSVPs
function maskPhoneFor(g: Guest, viewer?: Viewer): Guest {
  if (!viewer || allows(viewer, "guests.phones") || (viewer.contactId && g.addedByContactId === viewer.contactId)) return g;
  return { ...g, phone: g.phone ? `${g.phone.slice(0, 6)}••••${g.phone.slice(-2)}` : undefined };
}

/** What a viewer may see (Part D §29.3): family collaborators only see the guests they added. */
export function listGuests(weddingId: string, viewer?: Viewer) {
  const db = readDB();
  let guests = db.guests.filter((g) => g.weddingId === weddingId);
  if (viewer && !allows(viewer, "guests.view_all")) guests = guests.filter((g) => viewer.contactId && g.addedByContactId === viewer.contactId);
  return { guests: guests.map((g) => maskPhoneFor(g, viewer)), invites: db.invites.filter((i) => i.weddingId === weddingId && guests.some((g) => g.id === i.guestId)) };
}

export function quotaUsage(db: DB, weddingId: string, contactId: string) {
  return db.guests.filter((g) => g.weddingId === weddingId && g.addedByContactId === contactId).reduce((s, g) => s + 1 + g.plusOnes, 0);
}

export function addGuests(weddingId: string, guests: Partial<Guest>[], viewer?: Viewer) {
  return mutate((db) => {
    must(db.weddings.find((w) => w.id === weddingId), "Wedding");
    const me = viewer?.contactId ? db.contacts.find((c) => c.id === viewer.contactId) : undefined;
    const viaQuota = !!viewer && !allows(viewer, "guests.edit_side") && allows(viewer, "guests.edit_own");
    if (viewer && (viewer.readOnly || !allows(viewer, "guests.edit_own"))) throw new Forbidden("Your role can't add guests.");
    let used = me ? quotaUsage(db, weddingId, me.id) : 0;
    const quota = me?.quota ?? 0;
    let overQuota = 0;
    const clean = guests
      .filter((g) => g.name?.trim())
      .map<Guest>((g) => {
        const heads = 1 + Math.max(0, Number(g.plusOnes) || 0);
        let approval: Guest["approval"] = "approved";
        if (viaQuota) {
          if (used + heads > quota) {
            approval = "pending";
            overQuota += heads;
          }
          used += heads;
        }
        if (viewer && !viaQuota && !allows(viewer, "guests.edit_all") && viewer.side && g.side && g.side !== viewer.side && g.side !== "both") throw new Forbidden("You can add guests for your own side only.");
        return {
          id: newId("g"),
          weddingId,
          name: g.name!.trim(),
          phone: g.phone,
          side: viaQuota ? (me?.side ?? "both") : (g.side ?? viewer?.side ?? "bride"),
          relation: g.relation,
          group: g.group || `${g.name!.trim().split(" ").slice(-1)[0]} family`,
          city: g.city,
          dietary: g.dietary,
          needsStay: !!g.needsStay,
          needsTravel: !!g.needsTravel,
          vip: !!g.vip,
          plusOnes: heads - 1,
          kids: Math.max(0, Number(g.kids) || 0),
          elder: !!g.elder,
          tier: g.tier,
          arrival: g.arrival,
          departure: g.departure,
          travelMode: g.travelMode,
          language: g.language || "en",
          doNotCall: !!g.doNotCall,
          addedByContactId: viewer ? viewer.contactId : g.addedByContactId,
          approval,
        };
      });
    db.guests.push(...clean);
    track(db, "guests_imported", { count: clean.length, method: guests.length > 1 ? "bulk" : "manual" }, weddingId);
    return { added: clean, overQuota, quota, used };
  });
}

export function approveGuests(weddingId: string, guestIds: string[], approve: boolean, viewer?: Viewer) {
  return mutate((db) => {
    const ids = new Set(guestIds);
    if (approve) {
      for (const g of db.guests) if (g.weddingId === weddingId && ids.has(g.id)) g.approval = "approved";
    } else {
      db.guests = db.guests.filter((g) => !(g.weddingId === weddingId && ids.has(g.id) && g.approval === "pending"));
    }
    audit(db, { weddingId, actor: by(viewer), action: "guest_approve", entity: "guests", entityId: weddingId, detail: `${guestIds.length} ${approve ? "approved" : "trimmed"}` });
    return { ok: true };
  });
}

export function updateGuest(weddingId: string, guestId: string, patch: Partial<Guest>, viewer?: Viewer) {
  return mutate((db) => {
    const g = must(db.guests.find((x) => x.id === guestId && x.weddingId === weddingId), "Guest");
    if (viewer && !canEditGuest(viewer, g)) throw new Forbidden("You can edit only guests within your assigned scope.");
    if (viewer && !allows(viewer, "guests.edit_all") && patch.side && patch.side !== g.side)
      throw new Forbidden("Only guest managers can move guests between sides.");
    const { id: _i, weddingId: _w, approval: _a, addedByContactId: _b, ...rest } = patch;
    Object.assign(g, rest);
    return maskPhoneFor(g, viewer);
  });
}

export function bulkUpdateGuests(weddingId: string, guestIds: string[], patch: Partial<Guest>, viewer?: Viewer) {
  return mutate(() => guestIds.map((id) => updateGuest(weddingId, id, patch, viewer)).length);
}

export function deleteGuest(weddingId: string, guestId: string, viewer?: Viewer) {
  return mutate((db) => {
    const g = must(db.guests.find((x) => x.id === guestId && x.weddingId === weddingId), "Guest");
    if (viewer && !canEditGuest(viewer, g)) throw new Forbidden("You cannot remove this guest.");
    db.guests = db.guests.filter((x) => x.id !== guestId);
    db.invites = db.invites.filter((i) => i.guestId !== guestId);
  });
}

export function toggleInvite(weddingId: string, input: { guestId?: string; group?: string; eventId: string; invited: boolean }, viewer?: Viewer) {
  return mutate((db) => {
    const mine = db.invites.filter((i) => i.weddingId === weddingId);
    const guests = db.guests.filter((g) => g.weddingId === weddingId);
    const targets = guests.filter(g => input.group ? g.group === input.group : g.id === input.guestId);
    if (viewer && (!targets.length || targets.some(g => !canEditGuest(viewer, g)))) throw new Forbidden("You cannot change these invitations.");
    if (!db.events.some(e => e.weddingId === weddingId && e.id === input.eventId)) throw new BadRequest("Unknown event.");
    const next = input.group ? setGroupInvite(mine, guests, input.group, input.eventId, input.invited) : setInvite(mine, input.guestId!, input.eventId, input.invited);
    db.invites = [...db.invites.filter((i) => i.weddingId !== weddingId), ...next.map((o) => ({ ...o, weddingId }))];
  });
}

/** RSVP from the household's personal link (no login). */
export function submitHouseholdRsvp(weddingId: string, household: string, answers: { eventId: string; rsvp: "confirmed" | "declined" | "maybe"; attending?: number }[], extra: { arrival?: string; departure?: string; needsStay?: boolean; travelMode?: Guest["travelMode"]; dietary?: string }) {
  return mutate((db) => {
    const members = db.guests.filter((g) => g.weddingId === weddingId && (g.group || g.name) === household && g.approval !== "pending");
    if (!members.length) throw new NotFound("Household not found");
    const head = members[0];
    let inv: InviteOverride[] = db.invites.filter((i) => i.weddingId === weddingId);
    const enabledIds = new Set(db.events.filter((e) => e.weddingId === weddingId && e.enabled).map((e) => e.id));
    for (const a of answers) {
      if (!enabledIds.has(a.eventId)) continue;
      const max = members.reduce((s, g) => s + 1 + g.plusOnes, 0);
      for (const g of members) inv = setRsvp(inv, g.id, a.eventId, a.rsvp, a.rsvp === "confirmed" ? (g.id === head.id ? Math.min(Math.max(1, a.attending ?? max), max) - members.slice(1).reduce((s, x) => s + 1 + x.plusOnes, 0) : 1 + g.plusOnes) : undefined);
    }
    db.invites = [...db.invites.filter((i) => i.weddingId !== weddingId), ...inv.map((o) => ({ ...o, weddingId }))];
    for (const g of members) Object.assign(g, Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== undefined && v !== "")));
    track(db, "rsvp_received", { channel: "link" }, weddingId);
    return { ok: true };
  });
}

export function runCampaign(weddingId: string, input: { eventIds: string[]; guestIds: string[]; channel?: "ai_call" | "whatsapp" | "sms" }, viewer?: Viewer) {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
    const events = db.events.filter((e) => e.weddingId === weddingId && e.enabled && (input.eventIds.length === 0 || input.eventIds.includes(e.id)));
    const allGuests = db.guests.filter((g) => g.weddingId === weddingId && g.approval !== "pending");
    const targets = (input.guestIds.length ? allGuests.filter((g) => input.guestIds.includes(g.id)) : allGuests).filter((g) => !g.doNotCall && g.phone);
    const campaignId = newId("cmp");
    let invites: InviteOverride[] = db.invites.filter((i) => i.weddingId === weddingId);
    const results: Record<string, number> = {};
    const couple = `${w.coupleNames.bride} & ${w.coupleNames.groom}`;
    const called: string[] = [];
    for (const g of targets) {
      const invitedEvents = events.filter((e) => invites.find((i) => i.guestId === g.id && i.eventId === e.id)?.invited !== false);
      if (!invitedEvents.length) continue;
      called.push(g.id);
      const call = simulateCall(g, invitedEvents, couple, campaignId);
      results[call.outcome] = (results[call.outcome] ?? 0) + 1;
      g.lastCall = { outcome: call.outcome, summary: call.summary, transcript: call.transcript, at: nowISO() };
      for (const [eventId, ans] of Object.entries(call.perEvent)) {
        const rsvp = OUTCOME_TO_RSVP[ans] ?? "pending";
        invites = setRsvp(invites, g.id, eventId, rsvp, rsvp === "confirmed" ? call.attending : undefined);
      }
    }
    db.invites = [...db.invites.filter((i) => i.weddingId !== weddingId), ...invites.map((o) => ({ ...o, weddingId }))];
    const campaign = { id: campaignId, weddingId, eventIds: events.map((e) => e.id), guestIds: called, channel: input.channel ?? ("ai_call" as const), createdAt: nowISO(), results, simulated: true };
    db.campaigns.push(campaign);
    audit(db, { weddingId, actor: by(viewer), action: "call_campaign", entity: "campaign", entityId: campaignId, detail: JSON.stringify(results) });
    track(db, "ai_campaign_started", { guests: called.length, simulated: true }, weddingId);
    return campaign;
  });
}

/** Demo panel: a wave of RSVPs comes in, as if invites went out a week ago. */
export function simulateRsvpWave(weddingId: string, share = 0.35) {
  return mutate((db) => {
    const r = mulberry32(Date.now() % 100000);
    const events = db.events.filter((e) => e.weddingId === weddingId && e.enabled);
    let inv: InviteOverride[] = db.invites.filter((i) => i.weddingId === weddingId);
    let changed = 0;
    for (const g of db.guests.filter((x) => x.weddingId === weddingId && x.approval !== "pending")) {
      for (const e of events) {
        const o = inv.find((i) => i.guestId === g.id && i.eventId === e.id);
        if (o?.invited === false || (o?.rsvp && o.rsvp !== "pending")) continue;
        if (r() > share) continue;
        const x = r();
        inv = setRsvp(inv, g.id, e.id, x < 0.78 ? "confirmed" : x < 0.9 ? "declined" : "maybe", undefined);
        changed++;
      }
    }
    db.invites = [...db.invites.filter((i) => i.weddingId !== weddingId), ...inv.map((o) => ({ ...o, weddingId }))];
    track(db, "rsvp_received", { channel: "simulated", count: changed }, weddingId);
    return { changed };
  });
}

// ---------------------------------------------------------------- tasks
export function updateTask(id: string, patch: { status?: "todo" | "doing" | "done"; ownerContactId?: string; dueDate?: string; priority?: Task["priority"] }, viewer?: Viewer) {
  return mutate((db) => {
    const t = must(db.tasks.find((x) => x.id === id), "Task");
    if (viewer && (viewer.readOnly || !allows(viewer, "tasks.own") ||
      (!allows(viewer, "tasks.all") && (!viewer.contactId || t.ownerContactId !== viewer.contactId || "ownerContactId" in patch))))
      throw new Forbidden("You can update tasks assigned to you only.");
    for (const key of ["status", "ownerContactId", "dueDate", "priority"] as const) {
      if (Object.hasOwn(patch, key)) Object.assign(t, { [key]: patch[key] });
    }
    if (patch.status === "done") track(db, "task_completed", {}, t.weddingId);
    return t;
  });
}

export function addTask(weddingId: string, input: { title: string; category?: string; dueDate?: string; ownerContactId?: string }, viewer?: Viewer) {
  return mutate((db) => {
    if (viewer && (viewer.readOnly || !allows(viewer, "tasks.own") || (!allows(viewer, "tasks.all") &&
        (!viewer.contactId || (input.ownerContactId && input.ownerContactId !== viewer.contactId)))))
      throw new Forbidden("You cannot assign this task.");
    if (!input.title?.trim()) throw new BadRequest("What needs doing?");
    const t: Task = { id: newId("tk"), weddingId, title: input.title.trim(), category: input.category ?? "planning", dueDate: input.dueDate, ownerContactId: input.ownerContactId ?? (viewer && !allows(viewer, "tasks.all") ? viewer.contactId : undefined), dependsOn: [], status: "todo" };
    db.tasks.push(t);
    return t;
  });
}

// ---------------------------------------------------------------- vendor portal
export function vendorDashboard(vendorId: string) {
  const db = readDB();
  const vendor = must(db.vendors.find((v) => v.id === vendorId), "Vendor");
  const weddings = new Map(db.weddings.filter(w => w.isDemo).map((w) => [w.id, w]));
  const leads = db.leads
    .filter((l) => l.vendorId === vendorId && weddings.has(l.weddingId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((l) => {
      const w = weddings.get(l.weddingId);
      const contact = db.contacts.find((c) => c.id === l.callContactId);
      const events = db.events.filter((e) => l.eventIds.includes(e.id));
      return { ...l, wedding: w, contact, events, quotes: db.quotes.filter((q) => q.leadId === l.id).map((q) => ({ ...q, totals: quoteTotals(q) })) };
    });
  const bookings = db.bookings.filter((b) => b.vendorId === vendorId && weddings.has(b.weddingId)).map((b) => ({ ...b, wedding: weddings.get(b.weddingId), requests: db.paymentRequests.filter((p) => p.bookingId === b.id) }));
  const payouts = db.paymentRequests.filter((p) => p.vendorId === vendorId && weddings.has(p.weddingId) && p.payout);
  const lost = leads.filter((l) => l.status === "lost").length;
  const responded = leads.filter((l) => l.history.some((h) => h.by.startsWith("vendor")));
  const avgResponseMin = responded.length ? Math.round(responded.reduce((s, l) => s + (new Date(l.history.find((h) => h.by.startsWith("vendor"))!.at).getTime() - new Date(l.createdAt).getTime()) / 60000, 0) / responded.length) : undefined;
  return { vendor, leads, bookings, payouts, performance: { leads: leads.length, booked: leads.filter((l) => l.status === "booked").length, lost, avgResponseMin } };
}

export function verifyVendor(vendorId: string, verified: boolean, reason?: string) {
  return mutate((db) => {
    const v = must(db.vendors.find((x) => x.id === vendorId), "Vendor");
    v.verified = verified;
    (v.attrs as Record<string, unknown>).verificationNote = reason;
    audit(db, { actor: "admin", action: verified ? "verify" : "unverify", entity: "vendor", entityId: vendorId, detail: `${v.name}${reason ? `: ${reason}` : ""}` });
    return v;
  });
}

// ---------------------------------------------------------------- demo simulator
const SIM_PATH: Partial<Record<LeadStatus, LeadStatus>> = { sent: "seen", seen: "called", called: "quote_shared" };

/** Moves every open lead one realistic step and auto-quotes; raises advance requests for new bookings. */
export function simulateVendors(weddingId?: string) {
  const moved: string[] = [];
  const leads = listLeads({ weddingId }).filter((l) => SIM_PATH[l.status]);
  for (const l of leads) {
    const to = SIM_PATH[l.status]!;
    if (to === "quote_shared") createQuote({ leadId: l.id, items: defaultQuoteLines(getVendor(l.vendorId), l.guestCount), by: "vendor:simulated" });
    else transitionLead(l.id, to, "vendor:simulated");
    moved.push(`${l.id}→${to}`);
  }
  // Countered quotes get a revised version that meets the couple halfway.
  const db = readDB();
  for (const q of db.quotes.filter((x) => (!weddingId || x.weddingId === weddingId) && x.status === "sent")) {
    if (!q.counter) continue;
    const total = quoteTotals(q).total;
    const target = Math.round((total + q.counter.amount) / 2);
    const factor = target / total;
    createQuote({ leadId: q.leadId, items: q.items.map((i) => ({ ...i, unitPrice: Math.round(i.unitPrice * factor) })), by: "vendor:simulated", note: `Revised after your counter-offer of ₹${q.counter.amount.toLocaleString("en-IN")}` });
    moved.push(`${q.id}:revised`);
  }
  for (const b of readDB().bookings.filter((x) => (!weddingId || x.weddingId === weddingId) && x.status === "confirmed")) {
    if (!readDB().paymentRequests.some((p) => p.bookingId === b.id)) {
      createPaymentRequest({ bookingId: b.id, milestoneIndex: 0 });
      moved.push(`${b.id}:advance_requested`);
    }
  }
  return { moved };
}

export function readRouting(weddingId: string, categoryId: string): string | undefined {
  return routeContact(readDB(), weddingId, categoryId)?.id;
}

// ---------------------------------------------------------------- privacy (Part B §16.3)
export function exportWedding(weddingId: string) {
  const db = readDB();
  const pick = <T extends { weddingId?: string }>(rows: T[]) => rows.filter((r) => r.weddingId === weddingId);
  const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
  const { ownerKeyHash: _o, ...wedding } = w;
  return {
    exportedAt: nowISO(),
    wedding,
    events: pick(db.events),
    people: pick(db.contacts).map(({ inviteKeyHash: _k, ...c }) => c),
    guests: pick(db.guests),
    rsvps: pick(db.invites),
    tasks: pick(db.tasks),
    vendorDecisions: pick(db.decisions),
    outsidePayments: pick(db.outsidePayments),
    menus: pick(db.menus),
    hotels: pick(db.hotels),
    roomAllocations: pick(db.allocations),
    listings: pick(db.listings),
  };
}

export function deleteWedding(weddingId: string) {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
    if (w.isDemo) throw new BadRequest("Sample weddings can't be deleted; use Reset demo instead.");
    const keys = ["events", "contacts", "routing", "leads", "quotes", "bookings", "decisions", "paymentRequests", "outsidePayments", "guests", "invites", "tasks", "suggestionStates", "campaigns", "communications", "consents", "menus", "hotels", "allocations", "checkins", "notices", "listings"] as const;
    for (const k of keys) (db as unknown as Record<string, { weddingId?: string }[]>)[k] = (db[k] as { weddingId?: string }[]).filter((r) => r.weddingId !== weddingId);
    db.weddings = db.weddings.filter((x) => x.id !== weddingId);
    db.audit = db.audit.filter((a) => a.weddingId !== weddingId);
    db.analytics = db.analytics.map((a) => (a.weddingId === weddingId ? { ...a, weddingId: undefined } : a));
    track(db, "account_deleted", {});
    return { ok: true };
  });
}

export type { Menu };
