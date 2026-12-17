import crypto from "node:crypto";
import { MARKETPLACE, defaultBudgetSplit } from "@/domain/config";
import { generateTasks } from "@/domain/checklist";
import { addDays, today } from "@/domain/dates";
import { slaDue } from "@/domain/leads";
import { defaultMenuTemplate, MENU_COSTS, MENU_TEMPLATES } from "@/domain/menu";
import { milestoneAmounts, computePayout } from "@/domain/payments";
import { applicableCategories } from "@/domain/progress";
import { mulberry32, pick, intBetween, type Rng } from "@/domain/rng";
import { buildEvents } from "@/domain/templates";
import { defaultQuoteLines, quoteTotals } from "@/domain/vendors";
import type { Contact, Guest, InviteOverride, Lead, Menu, Rsvp, Task, Wedding, WeddingEvent } from "@/domain/types";
import { newId } from "../ids";
import type { DB } from "../store";
import { generateVendors } from "./vendors";

export const DEMO_WEDDING_IDS = ["wed_demo_hindu", "wed_demo_muslim"] as const;

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

/**
 * Seed: synthetic sample vendors and two shared demo weddings. All dates are relative to today
 * so the countdown is always computed, never typed (Part D §30.6). Every number on screen is
 * derived from these rows; nothing is typed twice.
 */
export function buildSeedDB(db: DB): DB {
  db.vendors = generateVendors();
  db.seededAt = new Date().toISOString();
  db.secret ??= crypto.randomBytes(32).toString("hex");
  seedHinduWedding(db);
  seedMuslimWedding(db);
  return db;
}

/** Public previews only need the two schedules, without vendors, guests or payments. */
export function sampleSchedules() {
  const samples = [scheduleHindu(), scheduleMuslim()];
  return { weddings: samples.map(({ w }) => w), events: samples.flatMap(({ events }) => events) };
}

function baseWedding(p: Partial<Wedding> & Pick<Wedding, "id" | "coupleNames" | "traditionIds" | "communityIds">): Wedding {
  return {
    isDestination: false,
    totalBudget: 2_500_000,
    flexibilityPct: 10,
    budgetSplit: defaultBudgetSplit(),
    fundedBy: "shared",
    approvalLimit: MARKETPLACE.defaultApprovalLimit,
    twoPersonThreshold: MARKETPLACE.twoPersonThreshold,
    datesDecided: true,
    preferences: {},
    onboardingStep: 10,
    createdAt: hoursAgo(24 * 40),
    isDemo: true,
    emergency: [
      { label: "National emergency number", phone: "112" },
      { label: "Ambulance", phone: "108" },
    ],
    ...p,
  };
}

let phoneSeq = 0;
function contact(weddingId: string, p: Partial<Contact> & Pick<Contact, "name" | "side" | "relation">): Contact {
  phoneSeq += 1;
  return {
    id: `ct_${weddingId.slice(9)}_${p.name.split(" ")[0].toLowerCase()}`,
    weddingId,
    phone: `+91 98${String(10_000_000 + phoneSeq * 7_331_17).slice(0, 8)}`,
    planningRoles: [],
    isPrimary: false,
    isOwner: false,
    language: "en",
    contactHours: "10:00–20:00",
    ...p,
  };
}

function pickVendor(db: DB, category: string, city: string, date: string, skip = 0) {
  return db.vendors.filter((v) => v.categoryId === category && v.verified && v.serviceCities.includes(city) && !v.blockedDates.includes(date))[skip];
}

interface HouseholdSpec { surname: string; city: string; side: Guest["side"]; tier: Guest["tier"]; diet: string; lang: string; stay: boolean; travel?: Guest["travelMode"] }

/** Households with believable sizes, cities and diets; plus-ones carry the unnamed members. */
function makeGuests(r: Rng, weddingId: string, specs: HouseholdSpec[], targetHeads: number, mainDate: string, firstNames: string[]): Guest[] {
  const sizes = specs.map((s) => (s.tier === "D" || s.tier === "E" ? pick(r, [1, 1, 2]) : pick(r, [2, 2, 3, 3, 4, 5])));
  let total = sizes.reduce((a, b) => a + b, 0);
  for (let i = 0; total < targetHeads; i = (i + 1) % sizes.length) if (specs[i].tier === "A" || specs[i].tier === "B") (sizes[i]++, total++);
  for (let i = sizes.length - 1; total > targetHeads; i = (i - 1 + sizes.length) % sizes.length) if (sizes[i] > 1) (sizes[i]--, total--);
  return specs.map((s, i) => {
    const people = sizes[i];
    const first = firstNames[i % firstNames.length];
    const kids = people >= 4 ? intBetween(r, 0, 2) : 0;
    const arrive = s.stay ? addDays(mainDate, -pick(r, [1, 2, 2])) : undefined;
    return {
      id: `g_${weddingId.slice(9)}_${String(i + 1).padStart(3, "0")}`,
      weddingId,
      name: `${first} ${s.surname}`,
      phone: r() < 0.93 ? `+91 9${String(100_000_000 + Math.floor(r() * 799_999_999)).slice(0, 9)}` : undefined,
      side: s.side,
      relation: s.tier === "A" ? "family" : s.tier === "B" ? "close family" : s.tier === "C" ? "extended family" : s.tier === "D" ? "friend" : "colleague",
      group: `${s.surname} (${s.city})`,
      city: s.city,
      dietary: s.diet,
      needsStay: s.stay,
      needsTravel: s.stay && s.travel !== "car",
      vip: s.tier === "A" && r() < 0.5,
      plusOnes: people - 1,
      kids,
      elder: (s.tier === "A" || s.tier === "B") && r() < 0.35,
      tier: s.tier,
      language: s.lang,
      doNotCall: false,
      arrival: arrive,
      departure: s.stay ? addDays(mainDate, pick(r, [1, 1, 2])) : undefined,
      travelMode: s.stay ? s.travel : undefined,
      arrivalPoint: s.stay && s.travel === "flight" ? "Jaipur airport (JAI)" : s.stay && s.travel === "train" ? "Jaipur Junction" : undefined,
      approval: "approved",
    } satisfies Guest;
  });
}

/** Independent RSVPs per event: each event has its own invite list and its own answers. */
function seedRsvps(r: Rng, weddingId: string, guests: Guest[], event: WeddingEvent, invite: (g: Guest) => boolean, targetConfirmed: number, declineRate: number): (InviteOverride & { weddingId: string })[] {
  const out: (InviteOverride & { weddingId: string })[] = [];
  const invited = guests.filter(invite);
  for (const g of guests) if (!invite(g)) out.push({ weddingId, guestId: g.id, eventId: event.id, invited: false });
  const shuffled = [...invited].sort(() => r() - 0.5);
  let confirmed = 0;
  for (const g of shuffled) {
    const heads = 1 + g.plusOnes;
    let rsvp: Rsvp = "pending";
    if (confirmed + heads <= targetConfirmed) {
      rsvp = "confirmed";
      confirmed += heads;
    } else if (r() < declineRate) rsvp = "declined";
    else if (r() < 0.25) rsvp = "maybe";
    if (rsvp !== "pending") out.push({ weddingId, guestId: g.id, eventId: event.id, rsvp, attendingCount: rsvp === "confirmed" ? heads : undefined });
  }
  return out;
}

function menuFor(weddingId: string, e: WeddingEvent, templateId: string | undefined, alcoholFree: boolean, staffMeals = 25): Menu {
  return {
    id: `mn_${e.id}`,
    weddingId,
    eventId: e.id,
    templateId,
    itemIds: templateId ? [...MENU_TEMPLATES[templateId].items] : [],
    wastagePct: MENU_COSTS.defaultWastagePct,
    unconfirmedPct: MENU_COSTS.defaultUnconfirmedPct,
    staffMeals,
    bar: alcoholFree ? "none" : e.alcohol ? "bar" : "mocktails",
    versions: [],
    comments: [],
  };
}

function assign(tasks: Task[], keys: string[], contactId: string) {
  for (const t of tasks) if (keys.includes(t.templateKey ?? "")) t.ownerContactId = contactId;
}

// ------------------------------------------------------------------ Ananya & Rohan
function scheduleHindu() {
  const id = "wed_demo_hindu";
  const mainDate = addDays(today(), 84);
  const w = baseWedding({
    id,
    coupleNames: { bride: "Ananya", groom: "Rohan" },
    traditionIds: ["hindu"],
    communityIds: ["hindu.punjabi"],
    brideCity: "delhi",
    groomCity: "mumbai",
    weddingCity: "jaipur",
    pincode: "302001",
    area: "Jaipur GPO, MI Road",
    state: "Rajasthan",
    isDestination: true,
    totalBudget: 4_500_000,
    mainDate,
    compressed: true,
    payerSplit: { bride: 50, groom: 40, couple: 10 },
    preferences: { vibe: "royal", palette: "ivory, marigold and rani pink", mustHaves: "Live dhol for the baraat; a Jain counter at every meal", sensitivities: "No alcohol at the pheras" },
  });

  const events = buildEvents({ weddingId: id, traditionIds: w.traditionIds, communityIds: w.communityIds, weddingCity: "jaipur", mainDate, peakGuests: 260, newId: () => newId("ev") });
  const on = new Set(["mehendi", "haldi", "sangeet", "vivah", "reception"]);
  for (const e of events) {
    e.enabled = on.has(e.templateKey ?? "");
    e.pincode = "302001";
  }
  const ev = (k: string) => events.find((e) => e.templateKey === k)!;
  const planned: Record<string, [number, number, string, string]> = {
    mehendi: [70, 50, "farmhouse", "Jaipur, Amer Road farmhouse"],
    haldi: [45, 35, "home", "Hotel lawns (bride's side)"],
    sangeet: [120, 100, "banquet", ""],
    vivah: [135, 125, "banquet", ""],
    reception: [140, 120, "hotel", ""],
  };
  for (const [k, [b, g, venueType, venueName]] of Object.entries(planned)) Object.assign(ev(k), { guestsBride: b, guestsGroom: g, venueType, venueName: venueName || undefined });
  ev("haldi").date = addDays(mainDate, -1);
  ev("sangeet").date = addDays(mainDate, -1);
  ev("reception").date = addDays(mainDate, 1);
  ev("vivah").dressCode = "Indian formal; pastels for the baraat";
  ev("sangeet").dressCode = "Glam: sequins welcome";
  ev("haldi").dressCode = "Yellow, and clothes you don't mind ruining";
  ev("mehendi").dressCode = "Greens and florals";
  ev("vivah").hostSide = "bride";
  ev("reception").hostSide = "groom";
  return { w, events, mainDate, id, ev };
}

function seedHinduWedding(db: DB) {
  const { w, events, mainDate, id, ev } = scheduleHindu();
  const r = mulberry32(20270310);
  db.weddings.push(w);
  db.events.push(...events);

  // People and roles (Part D §29.2)
  const ananya = contact(id, { name: "Ananya Kapoor", side: "bride", relation: "bride", isOwner: true, role: "owner", planningRoles: ["decision_maker"] });
  const rohan = contact(id, { name: "Rohan Malhotra", side: "groom", relation: "groom", isOwner: true, role: "owner", planningRoles: ["decision_maker"] });
  const rajesh = contact(id, { name: "Rajesh Kapoor", side: "bride", relation: "bride's father", isPrimary: true, role: "primary_contact", planningRoles: ["payer", "vendor_calls"], language: "hi" });
  const meera = contact(id, { name: "Meera Kapoor", side: "bride", relation: "bride's mother", role: "family", planningRoles: ["decor", "makeup", "rituals"], language: "hi", quota: 25 });
  const karan = contact(id, { name: "Karan Malhotra", side: "groom", relation: "groom's brother", role: "family", planningRoles: ["transport"], quota: 40 });
  const simran = contact(id, { name: "Simran Sethi", side: "bride", relation: "bride's friend", role: "coordinator", planningRoles: ["coordination"] });
  db.contacts.push(ananya, rohan, rajesh, meera, karan, simran);
  db.routing.push({ weddingId: id, categoryId: "caterer", contactId: rajesh.id }, { weddingId: id, categoryId: "decorator", contactId: meera.id }, { weddingId: id, categoryId: "makeup", contactId: meera.id }, { weddingId: id, categoryId: "local_transport", contactId: karan.id });

  // Venue: booked on the platform; test-mode advance released; 50% milestone awaiting approval.
  const vivah = ev("vivah");
  const venue = pickVendor(db, "venue", "jaipur", mainDate)!;
  const venueLead: Lead = {
    id: newId("ld"), weddingId: id, vendorId: venue.id, categoryId: "venue", eventIds: [ev("sangeet").id, vivah.id, ev("reception").id], date: mainDate,
    guestCount: 260, budgetMin: 600_000, budgetMax: 900_000, callContactId: rajesh.id, consentId: newId("cs"),
    status: "booked", slaDueAt: slaDue(hoursAgo(24 * 30), 24), createdAt: hoursAgo(24 * 30),
    history: [
      { from: null, to: "sent", by: "owner:Ananya Kapoor", at: hoursAgo(24 * 30) },
      { from: "sent", to: "called", by: "vendor", at: hoursAgo(24 * 30 - 4) },
      { from: "called", to: "quote_shared", by: "vendor", at: hoursAgo(24 * 28) },
      { from: "quote_shared", to: "booked", by: "owner:Ananya Kapoor", at: hoursAgo(24 * 25) },
    ],
  };
  const venueQuote = { id: newId("qt"), leadId: venueLead.id, weddingId: id, vendorId: venue.id, items: [{ label: "Venue rental: Sangeet, Vivah and Reception (lawn + hall)", qty: 1, unitPrice: 650_000 }, { label: "Power backup and generator", qty: 1, unitPrice: 35_000 }], gstPct: 18, validUntil: addDays(today(), -20), status: "accepted" as const, createdAt: hoursAgo(24 * 28) };
  const contract = quoteTotals(venueQuote).total;
  const booking = {
    id: newId("bk"), weddingId: id, vendorId: venue.id, categoryId: "venue", quoteId: venueQuote.id, contractAmount: contract,
    milestones: MARKETPLACE.defaultMilestones.map((m) => ({ label: m.label, pct: m.pct, dueDate: m.dueOffsetDays === 0 ? addDays(today(), -25) : addDays(mainDate, m.dueOffsetDays) })),
    status: "confirmed" as const, paidBySide: "bride" as const, createdAt: hoursAgo(24 * 25),
  };
  venue.blockedDates.push(mainDate);
  const amounts = milestoneAmounts(contract, booking.milestones.map((m) => m.pct));
  db.leads.push(venueLead);
  db.quotes.push(venueQuote);
  db.bookings.push(booking);
  db.decisions.push({ weddingId: id, categoryId: "venue", decision: "yes", vendorName: venue.name, updatedAt: hoursAgo(24 * 25) });
  db.paymentRequests.push(
    {
      id: newId("pr"), weddingId: id, bookingId: booking.id, vendorId: venue.id, milestoneLabel: booking.milestones[0].label, amount: amounts[0],
      dueDate: booking.milestones[0].dueDate, status: "released", approvedBy: "Ananya Kapoor", simulated: true,
      approvals: [{ by: "Ananya Kapoor", at: hoursAgo(24 * 24.5) }, { by: "Rajesh Kapoor", at: hoursAgo(24 * 24.4) }],
      payment: { method: "upi", gatewayRef: "test_upi_seed", amount: amounts[0], paidAt: hoursAgo(24 * 24), receiptNo: "TEST-RCPT-000001" },
      payout: { ...computePayout(amounts[0], MARKETPLACE.commissionPct, MARKETPLACE.transactionFeePct, MARKETPLACE.gstOnFeesPct), releasedAt: hoursAgo(24 * 22) },
      history: [
        { from: null, to: "requested", by: "vendor", at: hoursAgo(24 * 25) },
        { from: "requested", to: "approved", by: "owner:Ananya Kapoor", at: hoursAgo(24 * 24.4) },
        { from: "approved", to: "paid_held", by: "owner:Ananya Kapoor", at: hoursAgo(24 * 24), note: "Test payment" },
        { from: "paid_held", to: "released", by: "system", at: hoursAgo(24 * 22), note: "Vendor confirmed the booking in writing; released within 48 hours" },
      ],
      createdAt: hoursAgo(24 * 25),
    },
    {
      id: newId("pr"), weddingId: id, bookingId: booking.id, vendorId: venue.id, milestoneLabel: booking.milestones[1].label, amount: amounts[1],
      dueDate: booking.milestones[1].dueDate, status: "requested", simulated: true, approvals: [],
      history: [{ from: null, to: "requested", by: "vendor", at: hoursAgo(5) }],
      createdAt: hoursAgo(5),
    },
  );

  // Locked outside the platform: photographer and pandit. Committed: outfits and jewellery.
  db.decisions.push(
    { weddingId: id, categoryId: "photographer", decision: "yes", vendorName: "Studio run by a family friend", contact: "+91 98xxxx1234", contractAmount: 320_000, paidBySide: "groom", updatedAt: hoursAgo(24 * 18) },
    { weddingId: id, categoryId: "officiant", decision: "yes", vendorName: "Pt. Sharma (family pandit)", contractAmount: 51_000, paidBySide: "bride", updatedAt: hoursAgo(24 * 16) },
    { weddingId: id, categoryId: "jewellery", decision: "yes", vendorName: "Family jeweller, Chandni Chowk", contractAmount: 900_000, paidBySide: "bride", updatedAt: hoursAgo(24 * 12) },
    { weddingId: id, categoryId: "attire", decision: "yes", vendorName: "Designer studio, Mumbai", contractAmount: 350_000, paidBySide: "groom", updatedAt: hoursAgo(24 * 10) },
    { weddingId: id, categoryId: "local_transport", decision: "looking", updatedAt: hoursAgo(24 * 6) },
  );
  db.outsidePayments.push(
    { id: newId("op"), weddingId: id, categoryId: "photographer", vendorName: "Studio run by a family friend", amount: 80_000, mode: "bank", paidOn: addDays(today(), -18), paidBySide: "groom", loggedBy: "Rohan Malhotra", vendorConfirmed: true, createdAt: hoursAgo(24 * 18) },
    { id: newId("op"), weddingId: id, categoryId: "officiant", vendorName: "Pt. Sharma (family pandit)", amount: 11_000, mode: "cash", paidOn: addDays(today(), -16), paidBySide: "bride", note: "Shagun with the booking", loggedBy: "Rajesh Kapoor", createdAt: hoursAgo(24 * 16) },
  );

  // Caterer: quote shared, waiting on the couple. Decorator: lead past its 24-hour callback window.
  const caterer = pickVendor(db, "caterer", "jaipur", mainDate)!;
  const catLead: Lead = {
    id: newId("ld"), weddingId: id, vendorId: caterer.id, categoryId: "caterer", eventIds: events.filter((e) => e.enabled && e.vendorCategories.includes("caterer")).map((e) => e.id),
    date: mainDate, guestCount: 260, budgetMin: 900_000, budgetMax: 1_200_000, notes: "Jain counter at every meal; separate Jain kitchen.",
    callbackWindow: "Weekdays 6–8 pm", callContactId: rajesh.id, consentId: newId("cs"), status: "quote_shared",
    slaDueAt: slaDue(hoursAgo(72), 24), createdAt: hoursAgo(72),
    history: [
      { from: null, to: "sent", by: "owner:Ananya Kapoor", at: hoursAgo(72) },
      { from: "sent", to: "seen", by: "vendor", at: hoursAgo(70) },
      { from: "seen", to: "called", by: "vendor", at: hoursAgo(66) },
      { from: "called", to: "quote_shared", by: "vendor", at: hoursAgo(30) },
    ],
  };
  db.leads.push(catLead);
  db.quotes.push({ id: newId("qt"), leadId: catLead.id, weddingId: id, vendorId: caterer.id, items: defaultQuoteLines(caterer, 260), gstPct: 18, validUntil: addDays(today(), 10), status: "sent", createdAt: hoursAgo(30) });
  db.decisions.push({ weddingId: id, categoryId: "caterer", decision: "looking", updatedAt: hoursAgo(72) });
  const decor = pickVendor(db, "decorator", "jaipur", mainDate)!;
  db.leads.push({
    id: newId("ld"), weddingId: id, vendorId: decor.id, categoryId: "decorator", eventIds: [vivah.id], date: mainDate, guestCount: 260,
    budgetMin: 350_000, budgetMax: 500_000, notes: "Marigold and ivory, floral mandap.", callbackWindow: "Weekend mornings",
    callContactId: meera.id, consentId: newId("cs"), status: "sent", slaDueAt: slaDue(hoursAgo(30), 24), createdAt: hoursAgo(30),
    history: [{ from: null, to: "sent", by: "owner:Ananya Kapoor", at: hoursAgo(30) }],
  });

  // Guests: about a hundred households, 248 people invited to the wedding.
  const bride = ["Kapoor", "Sethi", "Bhatia", "Arora", "Anand", "Bedi", "Grover", "Sachdeva", "Chawla", "Ahuja", "Talwar", "Khanna", "Duggal", "Sodhi"];
  const groom = ["Malhotra", "Mehra", "Chopra", "Kohli", "Bajaj", "Suri", "Tandon", "Oberoi", "Puri", "Dhawan", "Saxena", "Gill"];
  const brideCities: [string, HouseholdSpec["travel"]][] = [["Delhi", "car"], ["Delhi", "train"], ["Chandigarh", "car"], ["Ludhiana", "train"], ["Amritsar", "flight"]];
  const groomCities: [string, HouseholdSpec["travel"]][] = [["Mumbai", "flight"], ["Pune", "flight"], ["Delhi", "car"], ["Mumbai", "flight"]];
  const diets = ["veg", "veg", "veg", "veg", "non_veg", "non_veg", "non_veg", "jain", "vegan"];
  const specs: HouseholdSpec[] = [];
  const add = (n: number, surnames: string[], cities: typeof brideCities, side: Guest["side"], tier: Guest["tier"]) => {
    for (let i = 0; i < n; i++) {
      const [city, travel] = pick(r, cities);
      specs.push({ surname: surnames[i % surnames.length], city, side, tier, diet: tier === "A" && side === "bride" && i % 5 === 3 ? "jain" : pick(r, diets), lang: tier === "A" || tier === "B" ? pick(r, ["hi", "hi", "en"]) : "en", stay: city !== "Jaipur" && r() < 0.85, travel });
    }
  };
  add(10, bride, brideCities, "bride", "A");
  add(14, bride, brideCities, "bride", "B");
  add(16, bride, brideCities, "bride", "C");
  add(9, groom, groomCities, "groom", "A");
  add(12, groom, groomCities, "groom", "B");
  add(13, groom, groomCities, "groom", "C");
  add(8, ["Rao", "Iyer", "Menon", "Shah", "Das", "Nair", "Joshi", "Verma"], [["Bangalore", "flight"], ["Gurgaon", "car"], ["Jaipur", "car"]], "bride", "D");
  add(7, ["Desai", "Pillai", "Reddy", "Kulkarni", "Fernandes", "Sen", "Bose"], [["Mumbai", "flight"], ["Bangalore", "flight"]], "groom", "D");
  add(8, ["Agarwal", "Jain", "Goyal", "Mittal", "Bansal", "Singhal", "Garg", "Gupta"], [["Gurgaon", "car"], ["Delhi", "car"], ["Mumbai", "flight"]], "both", "E");
  const firstNames = ["Amit", "Neha", "Vikram", "Pooja", "Sanjay", "Ritu", "Rahul", "Priya", "Arjun", "Kavita", "Sahil", "Ishita", "Dev", "Tanya", "Nikhil", "Riya", "Varun", "Kavya", "Aditya", "Sneha", "Manish", "Anjali", "Gaurav", "Divya", "Harsh", "Nisha", "Deepak", "Shalini", "Rohit", "Swati"];
  const guests = makeGuests(r, id, specs, 248, mainDate, firstNames);
  // Karan added the groom's friends through his 40-guest quota; two still wait for approval.
  const karanAdds = guests.filter((g) => g.side === "groom" && g.tier === "D");
  for (const g of karanAdds) g.addedByContactId = karan.id;
  const pendingFriends: Guest[] = [
    { id: "g_hindu_q01", weddingId: id, name: "Kabir Anand", phone: "+91 9811100221", side: "groom", relation: "friend", group: "Anand (Mumbai)", city: "Mumbai", dietary: "non_veg", needsStay: true, needsTravel: true, vip: false, plusOnes: 1, language: "en", doNotCall: false, tier: "D", addedByContactId: karan.id, approval: "pending" },
    { id: "g_hindu_q02", weddingId: id, name: "Tara Kulkarni", phone: "+91 9811100222", side: "groom", relation: "friend", group: "Kulkarni (Pune)", city: "Pune", dietary: "veg", needsStay: true, needsTravel: true, vip: false, plusOnes: 0, language: "en", doNotCall: false, tier: "D", addedByContactId: karan.id, approval: "pending" },
  ];
  db.guests.push(...guests, ...pendingFriends);

  const closeFamily = (g: Guest) => g.tier === "A" || g.tier === "B";
  db.invites.push(
    ...seedRsvps(r, id, guests, vivah, () => true, 186, 0.35),
    ...seedRsvps(r, id, guests, ev("reception"), () => true, 171, 0.3),
    ...seedRsvps(r, id, guests, ev("sangeet"), (g) => g.tier !== "E", 158, 0.25),
    ...seedRsvps(r, id, guests, ev("mehendi"), (g) => g.side !== "groom" || closeFamily(g), 84, 0.2),
    ...seedRsvps(r, id, guests, ev("haldi"), closeFamily, 61, 0.1),
  );

  // Stay: two hotel blocks in Jaipur, deliberately short on the busiest night.
  db.hotels.push(
    { id: "ht_hindu_amer", weddingId: id, name: "Amer Courtyard (sample hotel)", roomType: "Deluxe double", rooms: 30, ratePerNight: 9_500, checkIn: addDays(mainDate, -2), checkOut: addDays(mainDate, 2), releaseDate: addDays(mainDate, -21), payer: "bride", distanceKm: 2.5 },
    { id: "ht_hindu_hawa", weddingId: id, name: "Hawa Bagh Residency (sample hotel)", roomType: "Superior double", rooms: 22, ratePerNight: 6_800, checkIn: addDays(mainDate, -2), checkOut: addDays(mainDate, 2), releaseDate: addDays(mainDate, -14), payer: "groom", distanceKm: 6 },
  );

  // Menus: one per catered event, from the community template.
  for (const e of events.filter((x) => x.enabled && x.vendorCategories.includes("caterer"))) db.menus.push(menuFor(id, e, defaultMenuTemplate(w.traditionIds, w.communityIds, e.templateKey), false));

  // Tasks: compressed timeline (84 days to go), owners by role.
  const tasks = generateTasks({ weddingId: id, traditionIds: w.traditionIds, applicable: applicableCategories(events, db.decisions.filter((d) => d.weddingId === id)), mainDate, today: today(), newId: () => newId("tk") });
  for (const t of tasks) {
    if (["set_budget", "guest_list_draft", "kundli_match"].includes(t.templateKey ?? "")) t.status = "done";
    if (["book_venue", "book_photographer", "book_pandit_muhurat", "outfits_order"].includes(t.templateKey ?? "")) {
      t.status = "done";
      t.autoCompletedBy = "vendor finalized";
    }
  }
  assign(tasks, ["book_decorator", "book_makeup", "makeup_trial", "samagri_list", "book_mehendi"], meera.id);
  assign(tasks, ["local_transport", "travel_quotes"], karan.id);
  assign(tasks, ["book_caterer", "tasting", "final_headcount", "music_permit"], rajesh.id);
  assign(tasks, ["invites_print", "send_invites", "rsvp_campaign", "run_of_show"], simran.id);
  assign(tasks, ["set_budget", "guest_list_draft", "book_venue", "room_block", "emergency_sheet"], ananya.id);
  assign(tasks, ["book_photographer", "outfits_order", "final_fittings", "book_entertainment"], rohan.id);
  const caterTask = tasks.find((t) => t.templateKey === "book_caterer");
  if (caterTask) caterTask.status = "doing";
  db.tasks.push(...tasks);
  db.audit.push({ id: newId("au"), weddingId: id, actor: "system", action: "seed", entity: "wedding", entityId: id, at: new Date().toISOString() });
}

// ------------------------------------------------------------------ Zoya & Arman
function scheduleMuslim() {
  const id = "wed_demo_muslim";
  const mainDate = addDays(today(), 200);
  const w = baseWedding({
    id,
    coupleNames: { bride: "Zoya", groom: "Arman" },
    traditionIds: ["muslim"],
    communityIds: ["muslim.hyderabadi"],
    brideCity: "hyderabad",
    groomCity: "bangalore",
    weddingCity: "hyderabad",
    pincode: "500034",
    area: "Banjara Hills",
    state: "Telangana",
    totalBudget: 3_000_000,
    fundedBy: "parents",
    mainDate,
    payerSplit: { bride: 55, groom: 45, couple: 0 },
    preferences: { vibe: "traditional", palette: "emerald and gold", sensitivities: "No music during Maghrib and Isha; halal-certified (zabiha) catering only; separate seating for ladies at the Nikah" },
  });
  const events = buildEvents({ weddingId: id, traditionIds: w.traditionIds, communityIds: w.communityIds, weddingCity: "hyderabad", mainDate, peakGuests: 250, newId: () => newId("ev") });
  for (const e of events) e.pincode = "500034";
  return { w, events, mainDate, id };
}

function seedMuslimWedding(db: DB) {
  const { w, events, mainDate, id } = scheduleMuslim();
  const r = mulberry32(20270704);
  db.weddings.push(w);
  db.events.push(...events);
  const zoya = contact(id, { name: "Zoya Siddiqui", side: "bride", relation: "bride", isOwner: true, role: "owner", planningRoles: ["decision_maker"] });
  const arman = contact(id, { name: "Arman Qureshi", side: "groom", relation: "groom", isOwner: true, role: "owner", planningRoles: ["decision_maker"] });
  const farhan = contact(id, { name: "Farhan Siddiqui", side: "bride", relation: "bride's brother", isPrimary: true, role: "primary_contact", planningRoles: ["logistics", "payer"], language: "ur" });
  const shahid = contact(id, { name: "Shahid Qureshi", side: "groom", relation: "groom's uncle (Dubai)", role: "family", quota: 30, language: "ur" });
  const ayesha = contact(id, { name: "Ayesha Khan", side: "bride", relation: "bride's friend", role: "coordinator" });
  db.contacts.push(zoya, arman, farhan, shahid, ayesha);

  db.decisions.push({ weddingId: id, categoryId: "officiant", decision: "yes", vendorName: "Qazi from the family's masjid", contractAmount: 21_000, paidBySide: "bride", updatedAt: hoursAgo(24 * 5) });
  const caterer = pickVendor(db, "caterer", "hyderabad", mainDate);
  if (caterer) {
    db.leads.push({
      id: newId("ld"), weddingId: id, vendorId: caterer.id, categoryId: "caterer", eventIds: events.filter((e) => e.enabled && e.vendorCategories.includes("caterer")).map((e) => e.id),
      date: mainDate, guestCount: 250, budgetMin: 600_000, budgetMax: 800_000, notes: "Zabiha halal certificate needed. Separate serving for ladies at the Nikah.",
      callbackWindow: "After Isha, 9–10 pm", callContactId: farhan.id, consentId: newId("cs"), status: "called", slaDueAt: slaDue(hoursAgo(20), 24), createdAt: hoursAgo(20),
      history: [{ from: null, to: "sent", by: "owner:Zoya Siddiqui", at: hoursAgo(20) }, { from: "sent", to: "called", by: "vendor", at: hoursAgo(12) }],
    });
    db.decisions.push({ weddingId: id, categoryId: "caterer", decision: "looking", updatedAt: hoursAgo(20) });
  }

  const specs: HouseholdSpec[] = [];
  const bride = ["Siddiqui", "Hashmi", "Rizvi", "Ansari", "Baig", "Mirza", "Farooqui", "Hussain"];
  const groom = ["Qureshi", "Khan", "Sheikh", "Pasha", "Naqvi", "Abbasi"];
  for (let i = 0; i < 26; i++) specs.push({ surname: bride[i % bride.length], city: pick(r, ["Hyderabad", "Hyderabad", "Lucknow"]), side: "bride", tier: i < 8 ? "A" : i < 18 ? "B" : "C", diet: pick(r, ["non_veg", "non_veg", "non_veg", "veg"]), lang: "ur", stay: false });
  for (let i = 0; i < 20; i++) specs.push({ surname: groom[i % groom.length], city: pick(r, ["Bangalore", "Lucknow", "Dubai"]), side: "groom", tier: i < 6 ? "A" : i < 14 ? "B" : "C", diet: "non_veg", lang: pick(r, ["ur", "en"]), stay: true, travel: "flight" });
  for (let i = 0; i < 6; i++) specs.push({ surname: ["Reddy", "Rao", "Menon", "Thomas", "Das", "Iyer"][i], city: "Bangalore", side: "both", tier: "D", diet: pick(r, ["veg", "non_veg"]), lang: "en", stay: true, travel: "flight" });
  const guests = makeGuests(r, id, specs, 138, mainDate, ["Imran", "Sana", "Faisal", "Nida", "Tariq", "Hina", "Asif", "Rukhsar", "Salman", "Mehreen", "Junaid", "Farah", "Kamran", "Uzma", "Rehan", "Saba"]);
  for (const g of guests) if (g.city === "Dubai") {
    g.addedByContactId = shahid.id;
    g.arrivalPoint = "Hyderabad airport (HYD)";
  } else if (g.arrivalPoint) g.arrivalPoint = "Hyderabad airport (HYD)";
  db.guests.push(...guests);
  const nikah = events.find((e) => e.templateKey === "nikah")!;
  const walima = events.find((e) => e.templateKey === "walima")!;
  db.invites.push(...seedRsvps(r, id, guests, nikah, () => true, 64, 0.2), ...seedRsvps(r, id, guests, walima, () => true, 52, 0.2));
  db.hotels.push({ id: "ht_muslim_charminar", weddingId: id, name: "Charminar View Suites (sample hotel)", roomType: "Deluxe double", rooms: 18, ratePerNight: 7_200, checkIn: addDays(mainDate, -2), checkOut: addDays(mainDate, 2), releaseDate: addDays(mainDate, -21), payer: "groom", distanceKm: 4 });
  for (const e of events.filter((x) => x.enabled && x.vendorCategories.includes("caterer"))) db.menus.push(menuFor(id, e, defaultMenuTemplate(w.traditionIds, w.communityIds, e.templateKey), true));
  const tasks = generateTasks({ weddingId: id, traditionIds: w.traditionIds, applicable: applicableCategories(events, db.decisions.filter((d) => d.weddingId === id)), mainDate, today: today(), newId: () => newId("tk") });
  for (const t of tasks) if (t.category === "officiant" && t.templateKey?.startsWith("book")) (t.status = "done"), (t.autoCompletedBy = "vendor finalized");
  assign(tasks, ["book_caterer", "tasting", "final_headcount"], farhan.id);
  assign(tasks, ["travel_quotes", "local_transport"], shahid.id);
  assign(tasks, ["send_invites", "rsvp_campaign", "invites_print"], ayesha.id);
  db.tasks.push(...tasks);
}
