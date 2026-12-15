import { MARKETPLACE, defaultBudgetSplit } from "@/domain/config";
import { generateTasks } from "@/domain/checklist";
import { addDays, today } from "@/domain/dates";
import { setRsvp } from "@/domain/guests";
import { slaDue } from "@/domain/leads";
import { milestoneAmounts, computePayout } from "@/domain/payments";
import { applicableCategories } from "@/domain/progress";
import { buildEvents } from "@/domain/templates";
import { defaultQuoteLines, quoteTotals } from "@/domain/vendors";
import type { Contact, Guest, Lead, Wedding } from "@/domain/types";
import { newId } from "../ids";
import type { DB } from "../store";
import { generateVendors } from "./vendors";

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

/**
 * Seed: ~200 synthetic vendors + two demo weddings at different stages so every screen
 * has something to show. Wedding dates are relative to today so the demo never goes stale.
 */
export function buildSeedDB(db: DB): DB {
  db.vendors = generateVendors();
  seedHinduWedding(db);
  seedMuslimWedding(db);
  return db;
}

function baseWedding(p: Partial<Wedding> & Pick<Wedding, "id" | "coupleNames" | "traditionIds" | "communityIds">): Wedding {
  return {
    isDestination: false,
    totalBudget: 2_500_000,
    flexibilityPct: 10,
    budgetSplit: defaultBudgetSplit(),
    fundedBy: "shared",
    approvalLimit: MARKETPLACE.defaultApprovalLimit,
    datesDecided: true,
    preferences: {},
    onboardingStep: 10,
    createdAt: hoursAgo(24 * 20),
    ...p,
  };
}

function contact(weddingId: string, p: Partial<Contact> & Pick<Contact, "name" | "side" | "relation">): Contact {
  return {
    id: newId("ct"),
    weddingId,
    phone: `+9199${String(Math.floor(10_000_000 + Math.random() * 89_999_999)).slice(0, 8)}`,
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

function seedHinduWedding(db: DB) {
  const id = "wed_demo_hindu";
  const mainDate = addDays(today(), 123);
  const w = baseWedding({
    id,
    coupleNames: { bride: "Ananya", groom: "Rohan" },
    traditionIds: ["hindu"],
    communityIds: ["hindu.punjabi"],
    brideCity: "delhi",
    groomCity: "mumbai",
    weddingCity: "gurgaon",
    totalBudget: 4_500_000,
    mainDate,
    preferences: { vibe: "royal", palette: "ivory, gold and blush", mustHaves: "Live dhol for baraat", sensitivities: "No alcohol at the pheras or Mata ki Chowki" },
  });
  db.weddings.push(w);
  const events = buildEvents({ weddingId: id, traditionIds: w.traditionIds, communityIds: w.communityIds, weddingCity: "gurgaon", mainDate, peakGuests: 350, newId: () => newId("ev") });
  const reception = events.find((e) => e.templateKey === "reception");
  if (reception) reception.city = "delhi";
  db.events.push(...events);

  const ananya = contact(id, { name: "Ananya Kapoor", side: "bride", relation: "self", isOwner: true, planningRoles: ["decision_maker"] });
  const rohan = contact(id, { name: "Rohan Malhotra", side: "groom", relation: "self", isOwner: true, planningRoles: ["decision_maker"] });
  const father = contact(id, { name: "Rajesh Kapoor", side: "bride", relation: "parent", isPrimary: true, planningRoles: ["payer", "logistics"], language: "hi" });
  const mother = contact(id, { name: "Sunita Malhotra", side: "groom", relation: "parent", planningRoles: ["guest_handling"], language: "hi" });
  db.contacts.push(ananya, rohan, father, mother);
  db.routing.push({ weddingId: id, categoryId: "caterer", contactId: mother.id });

  // Venue: booked through the platform, advance released, 50% milestone awaiting approval.
  const venue = pickVendor(db, "venue", "gurgaon", mainDate)!;
  const vivah = events.find((e) => e.templateKey === "vivah")!;
  const venueLead: Lead = {
    id: newId("ld"), weddingId: id, vendorId: venue.id, categoryId: "venue", eventIds: [vivah.id], date: mainDate,
    guestCount: 350, budgetMin: 600_000, budgetMax: 900_000, callContactId: father.id, consentId: newId("cs"),
    status: "booked", slaDueAt: slaDue(hoursAgo(24 * 15), 24), createdAt: hoursAgo(24 * 15),
    history: [
      { from: null, to: "sent", by: "owner", at: hoursAgo(24 * 15) },
      { from: "sent", to: "called", by: "vendor", at: hoursAgo(24 * 15 - 3) },
      { from: "called", to: "quote_shared", by: "vendor", at: hoursAgo(24 * 14) },
      { from: "quote_shared", to: "booked", by: "owner", at: hoursAgo(24 * 10) },
    ],
  };
  const venueQuote = { id: newId("qt"), leadId: venueLead.id, weddingId: id, vendorId: venue.id, items: [{ label: "Venue rental: Vivah night (lawn + hall)", qty: 1, unitPrice: 650_000 }, { label: "Power backup and generator", qty: 1, unitPrice: 35_000 }], gstPct: 18, validUntil: addDays(today(), -5), status: "accepted" as const, createdAt: hoursAgo(24 * 14) };
  const contract = quoteTotals(venueQuote).total;
  const booking = {
    id: newId("bk"), weddingId: id, vendorId: venue.id, categoryId: "venue", quoteId: venueQuote.id, contractAmount: contract,
    milestones: MARKETPLACE.defaultMilestones.map((m) => ({ label: m.label, pct: m.pct, dueDate: m.dueOffsetDays === 0 ? addDays(today(), -10) : addDays(mainDate, m.dueOffsetDays) })),
    status: "confirmed" as const, paidBySide: "bride" as const, createdAt: hoursAgo(24 * 10),
  };
  venue.blockedDates.push(mainDate);
  const amounts = milestoneAmounts(contract, booking.milestones.map((m) => m.pct));
  db.leads.push(venueLead);
  db.quotes.push(venueQuote);
  db.bookings.push(booking);
  db.decisions.push({ weddingId: id, categoryId: "venue", decision: "yes", vendorName: venue.name, updatedAt: hoursAgo(24 * 10) });
  db.paymentRequests.push(
    {
      id: newId("pr"), weddingId: id, bookingId: booking.id, vendorId: venue.id, milestoneLabel: booking.milestones[0].label, amount: amounts[0],
      dueDate: booking.milestones[0].dueDate, status: "released", approvedBy: "Ananya Kapoor",
      payment: { method: "upi", gatewayRef: "demo_upi_seed", amount: amounts[0], paidAt: hoursAgo(24 * 9), receiptNo: "RCPT-SEED-000001" },
      payout: { ...computePayout(amounts[0], MARKETPLACE.commissionPct, MARKETPLACE.transactionFeePct), releasedAt: hoursAgo(24 * 8) },
      history: [
        { from: null, to: "requested", by: "vendor", at: hoursAgo(24 * 10) },
        { from: "requested", to: "approved", by: "owner:Ananya Kapoor", at: hoursAgo(24 * 9.5) },
        { from: "approved", to: "paid_held", by: "owner:Ananya Kapoor", at: hoursAgo(24 * 9) },
        { from: "paid_held", to: "released", by: "owner:Ananya Kapoor", at: hoursAgo(24 * 8) },
      ],
      createdAt: hoursAgo(24 * 10),
    },
    {
      id: newId("pr"), weddingId: id, bookingId: booking.id, vendorId: venue.id, milestoneLabel: booking.milestones[1].label, amount: amounts[1],
      dueDate: booking.milestones[1].dueDate, status: "requested",
      history: [{ from: null, to: "requested", by: "vendor", at: hoursAgo(5) }],
      createdAt: hoursAgo(5),
    },
  );

  // Photographer: finalized outside the platform (decision bar = Yes).
  db.decisions.push({ weddingId: id, categoryId: "photographer", decision: "yes", vendorName: "Family friend's studio (off-platform)", contact: "+91 98xxxx1234", contractAmount: 280_000, advancePaid: 80_000, paidBySide: "groom", updatedAt: hoursAgo(24 * 6) });
  // Not needed
  db.decisions.push({ weddingId: id, categoryId: "local_transport", decision: "not_needed", updatedAt: hoursAgo(24 * 6) });

  // Caterer: quote shared, waiting on the couple.
  const caterer = pickVendor(db, "caterer", "gurgaon", mainDate)!;
  const catLead: Lead = {
    id: newId("ld"), weddingId: id, vendorId: caterer.id, categoryId: "caterer", eventIds: events.filter((e) => e.enabled && e.vendorCategories.includes("caterer")).map((e) => e.id),
    date: mainDate, guestCount: 350, budgetMin: 800_000, budgetMax: 1_000_000, notes: "Jain counter needed for 30 guests at Mata ki Chowki.",
    callbackWindow: "Weekdays 6–8 PM", callContactId: mother.id, consentId: newId("cs"), status: "quote_shared",
    slaDueAt: slaDue(hoursAgo(72), 24), createdAt: hoursAgo(72),
    history: [
      { from: null, to: "sent", by: "owner", at: hoursAgo(72) },
      { from: "sent", to: "seen", by: "vendor", at: hoursAgo(70) },
      { from: "seen", to: "called", by: "vendor", at: hoursAgo(66) },
      { from: "called", to: "quote_shared", by: "vendor", at: hoursAgo(30) },
    ],
  };
  db.leads.push(catLead);
  db.quotes.push({ id: newId("qt"), leadId: catLead.id, weddingId: id, vendorId: caterer.id, items: defaultQuoteLines(caterer, 350), gstPct: 18, validUntil: addDays(today(), 10), status: "sent", createdAt: hoursAgo(30) });
  db.decisions.push({ weddingId: id, categoryId: "caterer", decision: "looking", updatedAt: hoursAgo(72) });

  // Decorator: lead sent 30h ago, vendor hasn't responded → SLA breach nudge.
  const decor = pickVendor(db, "decorator", "gurgaon", mainDate)!;
  db.leads.push({
    id: newId("ld"), weddingId: id, vendorId: decor.id, categoryId: "decorator", eventIds: [vivah.id], date: mainDate, guestCount: 350,
    budgetMin: 300_000, budgetMax: 450_000, notes: "Ivory and gold, floral mandap.", callbackWindow: "Weekend mornings",
    callContactId: father.id, consentId: newId("cs"), status: "sent", slaDueAt: slaDue(hoursAgo(30), 24), createdAt: hoursAgo(30),
    history: [{ from: null, to: "sent", by: "owner", at: hoursAgo(30) }],
  });

  // Guests
  const fam: [string, string, Guest["side"], string, number, string, boolean][] = [
    ["Kapoor", "Delhi", "bride", "veg", 3, "hi", false], ["Sethi", "Chandigarh", "bride", "veg", 2, "hi", true], ["Bhatia", "Delhi", "bride", "non_veg", 1, "en", false],
    ["Arora", "Ludhiana", "bride", "jain", 2, "hi", true], ["Malhotra", "Mumbai", "groom", "veg", 3, "hi", true], ["Khanna", "Mumbai", "groom", "non_veg", 1, "en", true],
    ["Chopra", "Pune", "groom", "veg", 2, "en", true], ["Friends (Ananya)", "Bangalore", "bride", "non_veg", 0, "en", true], ["Friends (Rohan)", "Mumbai", "groom", "non_veg", 0, "en", true],
  ];
  const firstNames = ["Amit", "Neha", "Vikram", "Pooja", "Karan", "Simran", "Rahul", "Priya", "Arjun", "Meera", "Sahil", "Ishita", "Dev", "Tanya", "Nikhil", "Riya", "Varun", "Kavya", "Aditya", "Sneha", "Manish", "Anjali", "Gaurav", "Divya", "Harsh", "Nisha"];
  let gi = 0;
  const guests: Guest[] = [];
  for (const [group, city, side, dietary, perFam, language, stay] of fam) {
    const members = group.startsWith("Friends") ? 4 : 3;
    for (let k = 0; k < members; k++) {
      const first = firstNames[gi++ % firstNames.length];
      guests.push({
        id: newId("g"), weddingId: id, name: group.startsWith("Friends") ? `${first} ${["Rao", "Iyer", "Shah", "Das"][k]}` : `${first} ${group}`,
        phone: `+9198${String(20_000_000 + gi * 7919).slice(0, 8)}`, side, relation: group.startsWith("Friends") ? "friend" : k === 0 ? "uncle/aunt" : "cousin",
        group, city, dietary, needsStay: stay, needsTravel: stay && k === 0, vip: k === 0 && !group.startsWith("Friends"), plusOnes: k === 0 ? Math.min(perFam, 3) : 0,
        language, doNotCall: false,
      });
    }
  }
  db.guests.push(...guests);
  // Some RSVPs already in (first 3 families confirmed for Vivah and Mehendi)
  let inv: DB["invites"] = [];
  const mehendi = events.find((e) => e.templateKey === "mehendi")!;
  guests.slice(0, 9).forEach((g) => {
    inv = setRsvp(inv, g.id, vivah.id, "confirmed").map((o) => ({ ...o, weddingId: id }));
    inv = setRsvp(inv, g.id, mehendi.id, g.side === "bride" ? "confirmed" : "maybe").map((o) => ({ ...o, weddingId: id }));
  });
  // Friends not invited to Mata ki Chowki
  const chowki = events.find((e) => e.templateKey === "ganesh_pooja");
  if (chowki) for (const g of guests.filter((x) => x.group?.startsWith("Friends"))) inv.push({ weddingId: id, guestId: g.id, eventId: chowki.id, invited: false });
  db.invites.push(...inv);

  const tasks = generateTasks({ weddingId: id, traditionIds: w.traditionIds, applicable: applicableCategories(events, db.decisions.filter((d) => d.weddingId === id)), mainDate, today: today(), newId: () => newId("tk") });
  for (const t of tasks) if (["set_budget", "guest_list_draft", "book_venue", "book_photographer"].includes(t.templateKey ?? "")) t.status = "done";
  const caterTask = tasks.find((t) => t.templateKey === "book_caterer");
  if (caterTask) { caterTask.status = "doing"; caterTask.ownerContactId = mother.id; }
  db.tasks.push(...tasks);
  db.audit.push({ id: newId("au"), weddingId: id, actor: "system", action: "seed", entity: "wedding", entityId: id, at: new Date().toISOString() });
}

function seedMuslimWedding(db: DB) {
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
    totalBudget: 3_000_000,
    fundedBy: "parents",
    mainDate,
    preferences: { vibe: "traditional", palette: "emerald and gold", sensitivities: "No music during Maghrib and Isha prayers; halal-certified catering only" },
  });
  db.weddings.push(w);
  const events = buildEvents({ weddingId: id, traditionIds: w.traditionIds, communityIds: w.communityIds, weddingCity: "hyderabad", mainDate, peakGuests: 500, newId: () => newId("ev") });
  db.events.push(...events);
  db.contacts.push(
    contact(id, { name: "Zoya Siddiqui", side: "bride", relation: "self", isOwner: true, planningRoles: ["decision_maker"] }),
    contact(id, { name: "Arman Qureshi", side: "groom", relation: "self", isOwner: true, planningRoles: ["decision_maker"] }),
    contact(id, { name: "Farhan Siddiqui", side: "bride", relation: "sibling", isPrimary: true, planningRoles: ["logistics", "payer"], language: "ur" }),
  );
  db.tasks.push(...generateTasks({ weddingId: id, traditionIds: w.traditionIds, applicable: applicableCategories(events, []), mainDate, today: today(), newId: () => newId("tk") }));
}
