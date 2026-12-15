import {
  BUDGET_BUCKETS,
  CITIES,
  MARKETPLACE,
  TRADITIONS,
  VENDOR_CATEGORIES,
  categoryById,
  defaultBudgetSplit,
} from "@/domain/config";
import { bucketForCategory, computeBudget, plannedAmount, settleSides } from "@/domain/budget";
import { generateTasks } from "@/domain/checklist";
import { addDays, daysBetween, today as todayISO } from "@/domain/dates";
import { headcount, OUTCOME_TO_RSVP, setGroupInvite, setInvite, setRsvp } from "@/domain/guests";
import { canTransitionLead, isOpen, LeadError, slaDue, validateNewLead } from "@/domain/leads";
import { milestoneAmounts, transitionPayment } from "@/domain/payments";
import { applicableCategories, computeProgress, eventProgress } from "@/domain/progress";
import { computeSuggestions } from "@/domain/suggestions";
import { buildEvents, mainEventKey } from "@/domain/templates";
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
  PaymentAction,
  QuoteLine,
  RoutingRule,
  Side,
  Vendor,
  Wedding,
  WeddingEvent,
} from "@/domain/types";
import { audit, mutate, newId, nowISO, readDB, type DB } from "./store";

export class NotFound extends Error {}
export class BadRequest extends Error {}

const must = <T,>(v: T | undefined, what: string): T => {
  if (!v) throw new NotFound(`${what} not found`);
  return v;
};

// ---------------------------------------------------------------- config
export function configBundle() {
  return { traditions: TRADITIONS, vendorCategories: VENDOR_CATEGORIES, budgetBuckets: BUDGET_BUCKETS, cities: CITIES, marketplace: MARKETPLACE };
}

// ---------------------------------------------------------------- weddings
export function listWeddings() {
  return readDB().weddings;
}

export function createWedding(input: {
  bride?: string;
  groom?: string;
  traditionIds: string[];
  communityIds: string[];
  customTradition?: string;
}): Wedding {
  return mutate((db) => {
    const w: Wedding = {
      id: newId("wed"),
      coupleNames: { bride: input.bride || "Bride", groom: input.groom || "Groom" },
      traditionIds: input.traditionIds.length ? input.traditionIds : ["custom"],
      communityIds: input.communityIds,
      customTradition: input.customTradition,
      isDestination: false,
      totalBudget: 2_500_000,
      flexibilityPct: 10,
      budgetSplit: defaultBudgetSplit(),
      fundedBy: "shared",
      approvalLimit: MARKETPLACE.defaultApprovalLimit,
      datesDecided: false,
      preferences: {},
      onboardingStep: 2,
      createdAt: nowISO(),
    };
    db.weddings.push(w);
    db.events.push(...buildEvents({ weddingId: w.id, traditionIds: w.traditionIds, communityIds: w.communityIds, peakGuests: 300, newId: () => newId("ev") }));
    audit(db, { weddingId: w.id, actor: "owner", action: "create", entity: "wedding", entityId: w.id });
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

export function updateWedding(id: string, patch: Partial<Wedding> & { rebuildEvents?: boolean; peakGuests?: number; reanchor?: boolean }) {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === id), "Wedding");
    const { rebuildEvents, peakGuests, reanchor, ...rest } = patch;
    const traditionsChanged =
      (rest.traditionIds && rest.traditionIds.join() !== w.traditionIds.join()) ||
      (rest.communityIds && rest.communityIds.join() !== w.communityIds.join());
    Object.assign(w, rest, { id: w.id });
    if (rebuildEvents || traditionsChanged) {
      db.events = db.events.filter((e) => e.weddingId !== id);
      db.events.push(
        ...buildEvents({
          weddingId: id,
          traditionIds: w.traditionIds,
          communityIds: w.communityIds,
          weddingCity: w.weddingCity,
          mainDate: w.mainDate,
          peakGuests: peakGuests ?? 300,
          newId: () => newId("ev"),
        }),
      );
    } else if (rest.weddingCity) {
      // default each event's city to the wedding city unless the couple overrode it
      for (const e of db.events) if (e.weddingId === id && !e.city) e.city = rest.weddingCity;
    }
    if (rest.mainDate) {
      // re-anchor undated events to the main date using template offsets
      const evs = db.events.filter((e) => e.weddingId === id);
      const ref = buildEvents({ weddingId: id, traditionIds: w.traditionIds, communityIds: w.communityIds, mainDate: rest.mainDate, peakGuests: 0, newId: () => "" });
      for (const e of evs) if (!e.date || reanchor) e.date = ref.find((r) => r.templateKey === e.templateKey)?.date ?? e.date;
    }
    audit(db, { weddingId: id, actor: "owner", action: "update", entity: "wedding", entityId: id, detail: Object.keys(rest).join(",") });
    return w;
  });
}

export function replaceEvents(weddingId: string, events: Partial<WeddingEvent>[]) {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
    db.events = db.events.filter((e) => e.weddingId !== weddingId);
    const clean = events.map<WeddingEvent>((e) => ({
      id: e.id || newId("ev"),
      weddingId,
      templateKey: e.templateKey,
      name: e.name || "Custom event",
      enabled: e.enabled ?? true,
      city: e.city || w.weddingCity,
      date: e.date || undefined,
      time: e.time || undefined,
      guestsBride: Math.max(0, Number(e.guestsBride) || 0),
      guestsGroom: Math.max(0, Number(e.guestsGroom) || 0),
      venueType: e.venueType || "banquet",
      setting: e.setting || "either",
      timeOfDay: e.timeOfDay || "evening",
      food: e.food || ["veg"],
      vendorCategories: e.vendorCategories ?? ["venue", "caterer", "decorator", "photographer"],
      ritualDifference: e.ritualDifference,
    }));
    db.events.push(...clean);
    // the main date follows the main event, if dated
    const main = clean.find((e) => e.templateKey === mainEventKey(w.traditionIds));
    if (main?.date) w.mainDate = main.date;
    audit(db, { weddingId, actor: "owner", action: "replace", entity: "events", entityId: weddingId });
    return clean;
  });
}

export function replaceContacts(weddingId: string, contacts: Partial<Contact>[], routing: RoutingRule[]) {
  return mutate((db) => {
    must(db.weddings.find((x) => x.id === weddingId), "Wedding");
    if (!contacts.some((c) => c.isPrimary)) throw new BadRequest("A primary contact is mandatory");
    db.contacts = db.contacts.filter((c) => c.weddingId !== weddingId);
    const idMap = new Map<string, string>();
    const clean = contacts.map<Contact>((c) => ({
      id: c.id && !c.id.startsWith("tmp_") ? c.id : (() => { const nid = newId("ct"); if (c.id) idMap.set(c.id, nid); return nid; })(),
      weddingId,
      name: c.name || "Unnamed",
      phone: c.phone || "",
      whatsapp: c.whatsapp,
      email: c.email,
      side: (c.side as Side) || "both",
      relation: c.relation || "other",
      planningRoles: c.planningRoles || [],
      isPrimary: !!c.isPrimary,
      isOwner: !!c.isOwner,
      language: c.language || "en",
      contactHours: c.contactHours,
    }));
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

export function finishOnboarding(weddingId: string) {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
    const events = db.events.filter((e) => e.weddingId === weddingId);
    const decisions = db.decisions.filter((d) => d.weddingId === weddingId);
    db.tasks = db.tasks.filter((t) => t.weddingId !== weddingId || !t.templateKey);
    db.tasks.push(
      ...generateTasks({
        weddingId,
        traditionIds: w.traditionIds,
        applicable: applicableCategories(events, decisions),
        mainDate: w.mainDate,
        today: todayISO(),
        newId: () => newId("tk"),
      }),
    );
    w.onboardingStep = 10;
    audit(db, { weddingId, actor: "owner", action: "finish_onboarding", entity: "wedding", entityId: weddingId });
    return w;
  });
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
  const events = db.events.filter((e) => e.weddingId === id).sort((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9"));
  const bookings = db.bookings.filter((b) => b.weddingId === id);
  const decisions = db.decisions.filter((d) => d.weddingId === id);
  const paymentRequests = db.paymentRequests.filter((p) => p.weddingId === id);
  const leads = db.leads.filter((l) => l.weddingId === id);
  const guests = db.guests.filter((g) => g.weddingId === id);
  const invites = db.invites.filter((i) => i.weddingId === id);
  const tasks = db.tasks.filter((t) => t.weddingId === id);
  const vendorsById = new Map(db.vendors.map((v) => [v.id, v]));

  const progress = computeProgress(events, bookings, decisions);
  const budget = computeBudget({ totalBudget: wedding.totalBudget, flexibilityPct: wedding.flexibilityPct, budgetSplit: wedding.budgetSplit, bookings, decisions, paymentRequests });
  const enabled = events.filter((e) => e.enabled);
  const headcounts = enabled.map((e) => headcount(e, guests, invites));
  const peak = peakGuests(events);
  const city = wedding.weddingCity;

  const bookedShareOnDate: Record<string, number> = {};
  const openInBudget: Record<string, number> = {};
  for (const cat of progress.pending) {
    const local = db.vendors.filter((v) => v.categoryId === cat && city && v.serviceCities.includes(city));
    if (!local.length) continue;
    if (wedding.mainDate) bookedShareOnDate[cat] = local.filter((v) => v.blockedDates.includes(wedding.mainDate!)).length / local.length;
    const planned = plannedAmount(wedding.totalBudget, wedding.budgetSplit[bucketForCategory(cat)] ?? 0);
    openInBudget[cat] = local.filter(
      (v) => v.verified && (!wedding.mainDate || !v.blockedDates.includes(wedding.mainDate)) && estimateCost(v, peak).min <= planned,
    ).length;
  }

  const states = db.suggestionStates.filter((s) => s.weddingId === id);
  const now = nowISO();
  const today = todayISO();
  const suggestions = computeSuggestions({ now, today, wedding, events, progress, budget, bookings, leads, vendorsById, paymentRequests, headcounts, bookedShareOnDate, openInBudget, states });

  const finalizedSet = new Set(progress.finalized);
  const notNeeded = new Set(decisions.filter((d) => d.decision === "not_needed").map((d) => d.categoryId));
  const openTasks = tasks.filter((t) => t.status !== "done").sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));

  const nextActions = [
    ...suggestions.filter((s) => s.severity === "critical" || s.severity === "warning").map((s) => ({ title: s.title, href: s.href, kind: "nudge" as const, due: undefined as string | undefined })),
    ...openTasks.map((t) => ({ title: t.title, href: `/w/${id}/checklist`, kind: "task" as const, due: t.dueDate })),
  ].slice(0, 5);

  const bookingSide = new Map(bookings.map((b) => [b.id, b.paidBySide]));
  const sidePayments = [
    ...paymentRequests.filter((p) => p.payment && p.status !== "refunded").map((p) => ({ amount: p.amount, side: bookingSide.get(p.bookingId) ?? ("both" as Side) })),
    ...decisions.filter((d) => d.decision === "yes" && d.advancePaid).map((d) => ({ amount: d.advancePaid!, side: d.paidBySide ?? ("both" as Side) })),
  ];

  return {
    wedding,
    events,
    contacts: db.contacts.filter((c) => c.weddingId === id),
    progress,
    budget,
    settlement: settleSides(sidePayments),
    daysToGo: wedding.mainDate ? daysBetween(today, wedding.mainDate) : undefined,
    suggestions,
    nextActions,
    upcomingPayments: paymentRequests.filter((p) => p.status === "requested" || p.status === "approved").map((p) => ({ ...p, vendor: vendorsById.get(p.vendorId) })),
    headcounts,
    rsvp: {
      guests: guests.length,
      invitedHeads: guests.reduce((s, g) => s + 1 + g.plusOnes, 0),
      confirmedHeads: headcounts.reduce((m, h) => Math.max(m, h.confirmedHeads), 0),
    },
    eventCards: enabled.map((e) => ({ event: e, progress: eventProgress(e, finalizedSet, notNeeded), headcount: headcounts.find((h) => h.eventId === e.id)! })),
    leads: leads.map((l) => ({ ...l, vendor: vendorsById.get(l.vendorId) })),
    bookings: bookings.map((b) => ({ ...b, vendor: vendorsById.get(b.vendorId) })),
    decisions,
    tasks,
    peakGuests: peak,
  };
}
export type WeddingState = ReturnType<typeof weddingState>;

export function setSuggestionState(weddingId: string, key: string, action: "dismiss" | "snooze") {
  return mutate((db) => {
    db.suggestionStates = db.suggestionStates.filter((s) => !(s.weddingId === weddingId && s.key === key));
    db.suggestionStates.push(
      action === "dismiss" ? { weddingId, key, dismissed: true } : { weddingId, key, snoozedUntil: new Date(Date.now() + 3 * 86_400_000).toISOString() },
    );
  });
}

// ---------------------------------------------------------------- vendors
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
  budget?: number; // bucket planned amount, used for relevance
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
  const sorted = [...results].sort((a, b) =>
    query.sort === "price" ? a.priceMin - b.priceMin : query.sort === "rating" ? b.rating - a.rating || b.reviewCount - a.reviewCount : score(b) - score(a),
  );
  return { vendors: sorted.map((v) => ({ ...v, estimate: estimateCost(v, guests) })), cityFallback, total: sorted.length };
}

export function getVendor(id: string) {
  return must(readDB().vendors.find((v) => v.id === id), "Vendor");
}

// ---------------------------------------------------------------- decisions (final decision bar)
export function setDecision(weddingId: string, categoryId: string, input: Partial<FinalizedVendorRecord> & { decision: Decision }) {
  return mutate((db) => {
    must(db.weddings.find((w) => w.id === weddingId), "Wedding");
    if (!categoryById(categoryId)) throw new BadRequest("Unknown category");
    db.decisions = db.decisions.filter((d) => !(d.weddingId === weddingId && d.categoryId === categoryId));
    const rec: FinalizedVendorRecord = {
      weddingId,
      categoryId,
      decision: input.decision,
      vendorName: input.vendorName,
      contact: input.contact,
      contractAmount: input.decision === "yes" ? Number(input.contractAmount) || undefined : undefined,
      advancePaid: input.decision === "yes" ? Number(input.advancePaid) || undefined : undefined,
      paymentDates: input.paymentDates,
      paidBySide: input.paidBySide,
      updatedAt: nowISO(),
    };
    db.decisions.push(rec);
    audit(db, { weddingId, actor: "owner", action: `decision:${input.decision}`, entity: "category", entityId: categoryId });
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
}): Lead {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === input.weddingId), "Wedding");
    const vendor = must(db.vendors.find((v) => v.id === input.vendorId), "Vendor");
    validateNewLead({ consent: input.consent, vendor, existingLeads: db.leads, weddingId: w.id, date: input.date, requireVerified: MARKETPLACE.requireVerifiedForLeads });
    const callContact = db.contacts.find((c) => c.id === input.callContactId && c.weddingId === w.id) ?? routeContact(db, w.id, vendor.categoryId);
    if (!callContact) throw new BadRequest("Add a primary contact before sharing your details");
    const createdAt = nowISO();
    const consentId = newId("cs");
    db.consents.push({
      id: consentId,
      weddingId: w.id,
      subjectId: callContact.id,
      purpose: "lead_share",
      text: `Share ${callContact.name}'s name and phone with ${vendor.name} so they can call back about this enquiry.`,
      givenAt: createdAt,
    });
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
      history: [{ from: null, to: "sent", by: "owner", at: createdAt }],
    };
    db.leads.push(lead);
    if (!db.decisions.some((d) => d.weddingId === w.id && d.categoryId === vendor.categoryId))
      db.decisions.push({ weddingId: w.id, categoryId: vendor.categoryId, decision: "looking", updatedAt: createdAt });
    audit(db, { weddingId: w.id, actor: "owner", action: "create_lead", entity: "lead", entityId: lead.id, detail: vendor.name });
    return lead;
  });
}

export function listLeads(filter: { weddingId?: string; vendorId?: string }) {
  const db = readDB();
  return db.leads
    .filter((l) => (!filter.weddingId || l.weddingId === filter.weddingId) && (!filter.vendorId || l.vendorId === filter.vendorId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function transitionLead(id: string, to: LeadStatus, by: string, note?: string) {
  return mutate((db) => {
    const lead = must(db.leads.find((l) => l.id === id), "Lead");
    if (!canTransitionLead(lead.status, to)) throw new LeadError("illegal_transition", `Cannot move a lead from ${lead.status} to ${to}`);
    lead.history.push({ from: lead.status, to, by, at: nowISO(), note });
    lead.status = to;
    audit(db, { weddingId: lead.weddingId, actor: by, action: `lead:${to}`, entity: "lead", entityId: id });
    return lead;
  });
}

// ---------------------------------------------------------------- quotes and bookings
export function createQuote(input: { leadId: string; items: QuoteLine[]; gstPct?: number; validDays?: number; by?: string }) {
  return mutate((db) => {
    const lead = must(db.leads.find((l) => l.id === input.leadId), "Lead");
    if (!isOpen(lead)) throw new BadRequest("Lead is closed");
    const items = input.items.filter((i) => i.label && i.qty > 0 && i.unitPrice >= 0);
    if (!items.length) throw new BadRequest("Add at least one line item");
    const quote = {
      id: newId("qt"),
      leadId: lead.id,
      weddingId: lead.weddingId,
      vendorId: lead.vendorId,
      items,
      gstPct: input.gstPct ?? 18,
      validUntil: addDays(todayISO(), input.validDays ?? 14),
      status: "sent" as const,
      createdAt: nowISO(),
    };
    db.quotes.push(quote);
    if (canTransitionLead(lead.status, "quote_shared")) {
      lead.history.push({ from: lead.status, to: "quote_shared", by: input.by ?? "vendor", at: nowISO() });
      lead.status = "quote_shared";
    }
    audit(db, { weddingId: lead.weddingId, actor: "vendor", action: "create_quote", entity: "quote", entityId: quote.id });
    return quote;
  });
}

export function listQuotes(filter: { weddingId?: string; vendorId?: string; leadId?: string }) {
  return readDB()
    .quotes.filter(
      (q) =>
        (!filter.weddingId || q.weddingId === filter.weddingId) &&
        (!filter.vendorId || q.vendorId === filter.vendorId) &&
        (!filter.leadId || q.leadId === filter.leadId),
    )
    .map((q) => ({ ...q, totals: quoteTotals(q) }));
}

export function acceptQuote(quoteId: string, paidBySide: Side = "both") {
  return mutate((db) => {
    const quote = must(db.quotes.find((q) => q.id === quoteId), "Quote");
    if (quote.status !== "sent") throw new BadRequest(`Quote is already ${quote.status}`);
    const lead = must(db.leads.find((l) => l.id === quote.leadId), "Lead");
    const vendor = must(db.vendors.find((v) => v.id === quote.vendorId), "Vendor");
    const wedding = must(db.weddings.find((w) => w.id === quote.weddingId), "Wedding");
    const date = lead.date ?? wedding.mainDate;
    if (date && vendor.blockedDates.includes(date)) throw new BadRequest("Vendor is no longer available on this date");

    const { total } = quoteTotals(quote);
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
    lead.history.push({ from: lead.status, to: "booked", by: "owner", at: nowISO() });
    lead.status = "booked";
    // Availability sync: block the date so the vendor cannot be double booked.
    if (date && !vendor.blockedDates.includes(date)) vendor.blockedDates.push(date);
    db.decisions = db.decisions.filter((d) => !(d.weddingId === wedding.id && d.categoryId === vendor.categoryId && d.decision !== "yes"));
    audit(db, { weddingId: wedding.id, actor: "owner", action: "accept_quote", entity: "booking", entityId: booking.id, detail: `${vendor.name} ₹${total}` });
    return booking;
  });
}

export function listBookings(filter: { weddingId?: string; vendorId?: string }) {
  const db = readDB();
  return db.bookings.filter((b) => (!filter.weddingId || b.weddingId === filter.weddingId) && (!filter.vendorId || b.vendorId === filter.vendorId));
}

// ---------------------------------------------------------------- payments
export function createPaymentRequest(input: { bookingId: string; milestoneIndex: number }) {
  return mutate((db) => {
    const booking = must(db.bookings.find((b) => b.id === input.bookingId), "Booking");
    const m = booking.milestones[input.milestoneIndex];
    if (!m) throw new BadRequest("Unknown milestone");
    const existing = db.paymentRequests.find(
      (p) => p.bookingId === booking.id && p.milestoneLabel === m.label && !["rejected", "cancelled", "refunded"].includes(p.status),
    );
    if (existing) throw new BadRequest("A request for this milestone already exists");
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
    .map((p) => ({ ...p, vendorName: vendors.get(p.vendorId)?.name ?? "Vendor" }));
}

export function paymentAction(id: string, action: PaymentAction, actor: Actor, method?: "upi" | "card" | "netbanking" | "emi") {
  return mutate((db) => {
    const idx = db.paymentRequests.findIndex((p) => p.id === id);
    if (idx < 0) throw new NotFound("Payment request not found");
    const pr = db.paymentRequests[idx];
    const wedding = must(db.weddings.find((w) => w.id === pr.weddingId), "Wedding");
    const next = transitionPayment(pr, action, actor, {
      now: nowISO(),
      approvalLimit: wedding.approvalLimit,
      commissionPct: MARKETPLACE.commissionPct,
      transactionFeePct: MARKETPLACE.transactionFeePct,
      method,
      gatewayRef: method ? `demo_${method}_${Date.now()}` : undefined,
    });
    db.paymentRequests[idx] = next;
    audit(db, { weddingId: pr.weddingId, actor: `${actor.role}:${actor.name}`, action: `payment:${action}`, entity: "payment_request", entityId: id });
    return next;
  });
}

/** Resolve the acting person for the current demo role. */
export function actorFor(weddingId: string, role: Actor["role"]): Actor {
  const db = readDB();
  const contacts = db.contacts.filter((c) => c.weddingId === weddingId);
  if (role === "owner") {
    const o = contacts.find((c) => c.isOwner);
    return { role, name: o?.name ?? "Couple", contactId: o?.id };
  }
  if (role === "primary_contact") {
    const p = contacts.find((c) => c.isPrimary);
    return { role, name: p?.name ?? "Primary contact", contactId: p?.id };
  }
  return { role, name: role };
}

// ---------------------------------------------------------------- guests
export function listGuests(weddingId: string) {
  const db = readDB();
  return { guests: db.guests.filter((g) => g.weddingId === weddingId), invites: db.invites.filter((i) => i.weddingId === weddingId) };
}

export function addGuests(weddingId: string, guests: Partial<Guest>[]) {
  return mutate((db) => {
    must(db.weddings.find((w) => w.id === weddingId), "Wedding");
    const clean = guests
      .filter((g) => g.name)
      .map<Guest>((g) => ({
        id: newId("g"),
        weddingId,
        name: g.name!,
        phone: g.phone,
        side: g.side ?? "bride",
        relation: g.relation,
        group: g.group,
        city: g.city,
        dietary: g.dietary,
        needsStay: !!g.needsStay,
        needsTravel: !!g.needsTravel,
        vip: !!g.vip,
        plusOnes: Math.max(0, Number(g.plusOnes) || 0),
        language: g.language || "en",
        doNotCall: !!g.doNotCall,
      }));
    db.guests.push(...clean);
    return clean;
  });
}

export function updateGuest(weddingId: string, guestId: string, patch: Partial<Guest>) {
  return mutate((db) => {
    const g = must(db.guests.find((x) => x.id === guestId && x.weddingId === weddingId), "Guest");
    Object.assign(g, patch, { id: g.id, weddingId });
    return g;
  });
}

export function toggleInvite(weddingId: string, input: { guestId?: string; group?: string; eventId: string; invited: boolean }) {
  return mutate((db) => {
    const mine = db.invites.filter((i) => i.weddingId === weddingId);
    const guests = db.guests.filter((g) => g.weddingId === weddingId);
    const next = input.group
      ? setGroupInvite(mine, guests, input.group, input.eventId, input.invited)
      : setInvite(mine, input.guestId!, input.eventId, input.invited);
    db.invites = [...db.invites.filter((i) => i.weddingId !== weddingId), ...next.map((o) => ({ ...o, weddingId }))];
  });
}

export function runCampaign(weddingId: string, input: { eventIds: string[]; guestIds: string[]; channel?: "ai_call" | "whatsapp" | "sms" }) {
  return mutate((db) => {
    const w = must(db.weddings.find((x) => x.id === weddingId), "Wedding");
    const events = db.events.filter((e) => e.weddingId === weddingId && e.enabled && (input.eventIds.length === 0 || input.eventIds.includes(e.id)));
    const allGuests = db.guests.filter((g) => g.weddingId === weddingId);
    const targets = (input.guestIds.length ? allGuests.filter((g) => input.guestIds.includes(g.id)) : allGuests).filter((g) => !g.doNotCall && g.phone);
    const campaignId = newId("cmp");
    let invites: InviteOverride[] = db.invites.filter((i) => i.weddingId === weddingId);
    const results: Record<string, number> = {};
    const couple = `${w.coupleNames.bride} & ${w.coupleNames.groom}`;
    for (const g of targets) {
      const invitedEvents = events.filter((e) => invites.find((i) => i.guestId === g.id && i.eventId === e.id)?.invited !== false);
      if (!invitedEvents.length) continue;
      const call = simulateCall(g, invitedEvents, couple, campaignId);
      results[call.outcome] = (results[call.outcome] ?? 0) + 1;
      g.lastCall = { outcome: call.outcome, summary: call.summary, transcript: call.transcript, at: nowISO() };
      for (const [eventId, ans] of Object.entries(call.perEvent)) {
        const rsvp = OUTCOME_TO_RSVP[ans] ?? "pending";
        invites = setRsvp(invites, g.id, eventId, rsvp, rsvp === "confirmed" ? call.attending : undefined);
      }
    }
    db.invites = [...db.invites.filter((i) => i.weddingId !== weddingId), ...invites.map((o) => ({ ...o, weddingId }))];
    const campaign = { id: campaignId, weddingId, eventIds: events.map((e) => e.id), guestIds: targets.map((g) => g.id), channel: input.channel ?? "ai_call", createdAt: nowISO(), results };
    db.campaigns.push(campaign);
    audit(db, { weddingId, actor: "owner", action: "call_campaign", entity: "campaign", entityId: campaignId, detail: JSON.stringify(results) });
    return campaign;
  });
}

// ---------------------------------------------------------------- tasks
export function updateTask(id: string, patch: { status?: "todo" | "doing" | "done"; ownerContactId?: string; dueDate?: string }) {
  return mutate((db) => {
    const t = must(db.tasks.find((x) => x.id === id), "Task");
    Object.assign(t, patch);
    return t;
  });
}

export function addTask(weddingId: string, input: { title: string; category?: string; dueDate?: string }) {
  return mutate((db) => {
    const t = { id: newId("tk"), weddingId, title: input.title, category: input.category ?? "planning", dueDate: input.dueDate, dependsOn: [], status: "todo" as const };
    db.tasks.push(t);
    return t;
  });
}

// ---------------------------------------------------------------- vendor portal
export function vendorDashboard(vendorId: string) {
  const db = readDB();
  const vendor = must(db.vendors.find((v) => v.id === vendorId), "Vendor");
  const weddings = new Map(db.weddings.map((w) => [w.id, w]));
  const leads = db.leads
    .filter((l) => l.vendorId === vendorId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((l) => {
      const w = weddings.get(l.weddingId);
      const contact = db.contacts.find((c) => c.id === l.callContactId);
      const events = db.events.filter((e) => l.eventIds.includes(e.id));
      return { ...l, wedding: w, contact, events, quotes: db.quotes.filter((q) => q.leadId === l.id).map((q) => ({ ...q, totals: quoteTotals(q) })) };
    });
  const bookings = db.bookings.filter((b) => b.vendorId === vendorId).map((b) => ({ ...b, wedding: weddings.get(b.weddingId), requests: db.paymentRequests.filter((p) => p.bookingId === b.id) }));
  const payouts = db.paymentRequests.filter((p) => p.vendorId === vendorId && p.payout);
  return { vendor, leads, bookings, payouts };
}

// ---------------------------------------------------------------- admin
export function adminOverview() {
  const db = readDB();
  const now = nowISO();
  const released = db.paymentRequests.filter((p) => p.payout);
  const gmv = db.bookings.filter((b) => b.status !== "cancelled").reduce((s, b) => s + b.contractAmount, 0);
  const take = released.reduce((s, p) => s + p.payout!.commission + p.payout!.fee, 0);
  const slaBreaches = db.leads.filter((l) => isOpen(l) && (l.status === "sent" || l.status === "seen") && now > l.slaDueAt).length;
  return {
    vendors: db.vendors.length,
    verified: db.vendors.filter((v) => v.verified).length,
    pendingVerification: db.vendors.filter((v) => !v.verified),
    weddings: db.weddings.length,
    leads: db.leads.length,
    bookings: db.bookings.length,
    gmv,
    take,
    disputes: db.paymentRequests.filter((p) => p.status === "disputed"),
    slaBreaches,
    leadToBooked: db.leads.length ? Math.round((db.leads.filter((l) => l.status === "booked").length / db.leads.length) * 100) : 0,
    audit: db.audit.slice(-25).reverse(),
  };
}

export function verifyVendor(vendorId: string, verified: boolean) {
  return mutate((db) => {
    const v = must(db.vendors.find((x) => x.id === vendorId), "Vendor");
    v.verified = verified;
    audit(db, { actor: "admin", action: verified ? "verify" : "unverify", entity: "vendor", entityId: vendorId });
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
    if (to === "quote_shared") {
      const v = getVendor(l.vendorId);
      createQuote({ leadId: l.id, items: defaultQuoteLines(v, l.guestCount), by: "vendor:simulated" });
    } else transitionLead(l.id, to, "vendor:simulated");
    moved.push(`${l.id}→${to}`);
  }
  const db = readDB();
  for (const b of db.bookings.filter((x) => (!weddingId || x.weddingId === weddingId) && x.status === "confirmed")) {
    if (!db.paymentRequests.some((p) => p.bookingId === b.id)) {
      createPaymentRequest({ bookingId: b.id, milestoneIndex: 0 });
      moved.push(`${b.id}:advance_requested`);
    }
  }
  return { moved };
}

export function readRouting(weddingId: string, categoryId: string): string | undefined {
  return routeContact(readDB(), weddingId, categoryId)?.id;
}
