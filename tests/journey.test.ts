import { beforeAll, describe, expect, it } from "vitest";

// End to end through the service layer and the real store (memory backend in tests).
let svc: typeof import("@/server/services");
let store: typeof import("@/server/store");

beforeAll(async () => {
  store = await import("@/server/store");
  svc = await import("@/server/services");
  store.resetDB();
});

describe("new couple: onboarding → generated workspace (Part D §28)", () => {
  it("creates a real, private wedding and generates events, tasks, menus and nudges idempotently", () => {
    const w = svc.createWedding({ bride: "Meera", groom: "Kabir", traditionIds: ["hindu"], communityIds: ["hindu.bengali"] }, { ownerKeyHash: "abc" });
    expect(w.isDemo).toBe(false);
    svc.updateWedding(w.id, { brideCity: "kolkata", groomCity: "bangalore", weddingCity: "kolkata", pincode: "700001", totalBudget: 3_000_000, mainDate: "2027-12-10", rebuildEvents: true, peakGuests: 300 });
    let bundle = svc.getWedding(w.id);
    expect(bundle.events.map((e) => e.templateKey)).toContain("bou_bhaat");
    expect(bundle.events.every((e) => e.city === "kolkata" && e.pincode === "700001")).toBe(true);
    expect(bundle.events.find((e) => e.templateKey === "vivah")?.startTime).toBe("19:00");
    expect(() => svc.updateWedding(w.id, { payerSplit: { bride: 60, groom: 60, couple: 0 } })).toThrow(/100%/);
    expect(() => svc.replaceContacts(w.id, [{ name: "Meera", isOwner: true }], [])).toThrow(/primary contact/);
    expect(() => svc.replaceContacts(w.id, [{ name: "Subhash", isPrimary: true }], [])).toThrow(/phone/);
    svc.replaceContacts(w.id, [
      { name: "Meera Sen", side: "bride", relation: "bride", isOwner: true, phone: "+919800000001" },
      { name: "Subhash Sen", side: "bride", relation: "bride's father", isPrimary: true, phone: "+919800000002" },
    ], []);
    const first = svc.generateWorkspace(w.id);
    const tasksAfterFirst = svc.weddingState(w.id).tasks.length;
    const second = svc.generateWorkspace(w.id);
    expect(second.tasksAdded).toBe(0); // idempotent
    expect(first.tasksAdded).toBe(tasksAfterFirst);
    bundle = svc.getWedding(w.id);
    expect(bundle.wedding.onboardingStep).toBe(10);
    const s = svc.weddingState(w.id);
    expect(s.progress.pct).toBe(0);
    expect(s.tasks.length).toBeGreaterThan(10);
    expect(s.menus.length).toBeGreaterThan(0);
    expect(s.nextMoves.length).toBeGreaterThan(0);
    // real workspaces never get sample vendors
    expect(() => svc.createLead({ weddingId: w.id, vendorId: svc.searchVendors({ category: "caterer" }).vendors[0].id, eventIds: [], guestCount: 300, budgetMin: 1, budgetMax: 2, consent: true })).toThrow(/Sample vendors/);
  });

  it("no date: events say date pending and a consultation task is created", () => {
    const w = svc.createWedding({ bride: "Sana", groom: "Imran", traditionIds: ["muslim"], communityIds: ["muslim.hyderabadi"] });
    svc.updateWedding(w.id, { weddingCity: "hyderabad", rebuildEvents: true, peakGuests: 250 });
    svc.replaceContacts(w.id, [{ name: "Sana", isOwner: true, phone: "9800000001" }, { name: "Faisal", isPrimary: true, phone: "+91 98000 00002" }], []);
    svc.generateWorkspace(w.id);
    const s = svc.weddingState(w.id);
    expect(s.events.every((e) => !e.date)).toBe(true);
    expect(s.tasks.some((t) => t.templateKey === "date_consultation")).toBe(true);
    expect(s.events.find((e) => e.templateKey === "jaloos")).toBeTruthy();
    expect(s.events.every((e) => e.alcohol === false)).toBe(true);
  });
});

describe("lead to booking on the sample marketplace", () => {
  it("runs lead → quote → counter-offer → revised quote → booking → test payment → release", () => {
    const wid = "wed_demo_hindu";
    const s0 = svc.weddingState(wid);
    const { vendors } = svc.searchVendors({ category: "dj_sound", city: "jaipur", date: s0.wedding.mainDate, verifiedOnly: true, guests: 200 });
    const vendor = vendors[0];
    expect(() => svc.createLead({ weddingId: wid, vendorId: vendor.id, eventIds: [], guestCount: 200, budgetMin: 1, budgetMax: 2, consent: false })).toThrow(/Consent/);
    const lead = svc.createLead({ weddingId: wid, vendorId: vendor.id, eventIds: [], date: s0.wedding.mainDate, guestCount: 200, budgetMin: 100_000, budgetMax: 200_000, consent: true });
    expect(lead.callContactId).toBe(s0.contacts.find((c) => c.isPrimary)!.id);
    svc.simulateVendors(wid);
    svc.simulateVendors(wid);
    svc.simulateVendors(wid);
    const [q1] = svc.listQuotes({ leadId: lead.id });
    expect(q1.version).toBe(1);
    svc.counterOffer(q1.id, Math.round(q1.totals.total * 0.8), "Please include lights");
    svc.simulateVendors(wid);
    const quotes = svc.listQuotes({ leadId: lead.id });
    expect(quotes).toHaveLength(2);
    const q2 = quotes.find((q) => q.status === "sent")!;
    expect(q2.version).toBe(2);
    expect(q2.totals.total).toBeLessThan(q1.totals.total);
    const booking = svc.acceptQuote(q2.id, "groom");
    expect(svc.getVendor(vendor.id).blockedDates).toContain(s0.wedding.mainDate);
    const s1 = svc.weddingState(wid);
    expect(s1.tasks.find((t) => t.templateKey === "book_entertainment")?.status).toBe("done");
    svc.simulateVendors(wid);
    const pr = svc.listPaymentRequests({ weddingId: wid }).find((p) => p.bookingId === booking.id)!;
    expect(pr.simulated).toBe(true);
    const owner = svc.actorFor(wid, "owner");
    const approved = svc.paymentAction(pr.id, "approve", owner);
    const ok = approved.status === "approved" ? approved : svc.paymentAction(pr.id, "approve", svc.actorFor(wid, "primary_contact"));
    expect(ok.status).toBe("approved");
    // test checkout: a failed attempt leaves it approved, nothing charged
    expect(svc.paymentAction(pr.id, "pay", owner, "upi", "fail").status).toBe("approved");
    const held = svc.paymentAction(pr.id, "pay", owner, "upi");
    expect(held.status).toBe("paid_held");
    expect(held.payment?.receiptNo).toMatch(/^TEST-RCPT/);
    const released = svc.paymentAction(pr.id, "confirm_milestone", owner);
    expect(released.payout!.net).toBe(released.amount - released.payout!.commission - released.payout!.fee - (released.payout!.gst ?? 0));
    const s2 = svc.weddingState(wid);
    expect(s2.budget.totals.testPaid).toBeGreaterThanOrEqual(pr.amount);
    expect(s2.budget.totals.paid).toBe(s1.budget.totals.paid); // test money is not real money
  });

  it("seeded demo weddings compute state and tell the spec's story", () => {
    const h = svc.weddingState("wed_demo_hindu");
    expect(h.daysToGo).toBe(84);
    expect(h.events.filter((e) => e.enabled).map((e) => e.templateKey)).toEqual(["mehendi", "haldi", "sangeet", "vivah", "reception"]);
    expect(h.rsvp.mainInvited).toBe(248);
    expect(h.rsvp.confirmedHeads).toBe(186);
    expect(h.progress.applicable).toHaveLength(6);
    expect(h.wedding.weddingCity).toBe("jaipur");
    expect(h.contacts.map((c) => c.role).sort()).toEqual(["coordinator", "family", "family", "owner", "owner", "primary_contact"]);
    expect(h.suggestions.some((s) => s.key.startsWith("sla:"))).toBe(true);
    // RSVPs are independent per event, not copies of each other
    const counts = h.headcounts.map((x) => x.confirmedHeads);
    expect(new Set(counts).size).toBe(counts.length);
    const m = svc.weddingState("wed_demo_muslim");
    expect(m.events.every((e) => !e.alcohol)).toBe(true);
  });

  it("simulated call campaign writes structured outcomes and respects do-not-call", () => {
    const { guests } = svc.listGuests("wed_demo_hindu");
    svc.updateGuest("wed_demo_hindu", guests[0].id, { doNotCall: true });
    const c = svc.runCampaign("wed_demo_hindu", { eventIds: [], guestIds: [] });
    expect(c.guestIds).not.toContain(guests[0].id);
    expect(c.simulated).toBe(true);
    expect(Object.values(c.results).reduce((a, b) => a + b, 0)).toBe(c.guestIds.length);
  });
});
