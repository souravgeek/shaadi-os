import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// The vertical journey from brief §16.2, end to end through the service layer and the real store:
// onboarding → lead shared → vendor receives lead → quote → booking → payment → release.
let svc: typeof import("@/server/services");

beforeAll(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shaadi-os-"));
  process.chdir(dir);
  svc = await import("@/server/services");
});

describe("vertical journey", () => {
  it("runs onboarding → lead → quote → booking → payment → release", () => {
    // seed exists
    expect(svc.searchVendors({}).total).toBeGreaterThanOrEqual(150);

    // 1. onboarding
    const w = svc.createWedding({ bride: "Meera", groom: "Kabir", traditionIds: ["hindu"], communityIds: ["hindu.bengali"] });
    svc.updateWedding(w.id, { brideCity: "kolkata", groomCity: "bangalore", weddingCity: "kolkata", totalBudget: 3_000_000, mainDate: "2027-12-10", rebuildEvents: true, peakGuests: 300 });
    let bundle = svc.getWedding(w.id);
    expect(bundle.events.map((e) => e.templateKey)).toContain("bou_bhaat");
    expect(bundle.events.every((e) => e.city === "kolkata")).toBe(true);
    expect(() => svc.replaceContacts(w.id, [{ name: "Meera", isOwner: true }], [])).toThrow(/primary contact/);
    svc.replaceContacts(w.id, [
      { name: "Meera Sen", side: "bride", relation: "self", isOwner: true, phone: "+919800000001" },
      { name: "Subhash Sen", side: "bride", relation: "parent", isPrimary: true, phone: "+919800000002" },
    ], []);
    svc.finishOnboarding(w.id);
    bundle = svc.getWedding(w.id);
    expect(bundle.wedding.onboardingStep).toBe(10);
    const state0 = svc.weddingState(w.id);
    expect(state0.progress.pct).toBe(0);
    expect(state0.tasks.length).toBeGreaterThan(10);

    // 2. discovery + lead
    const { vendors } = svc.searchVendors({ category: "caterer", city: "kolkata", date: "2027-12-10", verifiedOnly: true, guests: 300 });
    expect(vendors.length).toBeGreaterThan(0);
    const vendor = vendors[0];
    expect(() => svc.createLead({ weddingId: w.id, vendorId: vendor.id, eventIds: [], guestCount: 300, budgetMin: 1, budgetMax: 2, consent: false })).toThrow(/Consent/);
    const lead = svc.createLead({ weddingId: w.id, vendorId: vendor.id, eventIds: [bundle.events[0].id], date: "2027-12-10", guestCount: 300, budgetMin: 500_000, budgetMax: 700_000, callbackWindow: "Sat 10–12", consent: true });
    expect(lead.status).toBe("sent");
    expect(lead.callContactId).toBe(bundle.contacts.find((c) => c.isPrimary)!.id); // routed to primary contact
    expect(() => svc.createLead({ weddingId: w.id, vendorId: vendor.id, eventIds: [], guestCount: 300, budgetMin: 1, budgetMax: 2, consent: true })).toThrow(/already/);

    // 3. vendor receives the lead (vendor portal) and responds (demo simulator)
    expect(svc.vendorDashboard(vendor.id).leads.some((l) => l.id === lead.id)).toBe(true);
    svc.simulateVendors(w.id); // seen
    svc.simulateVendors(w.id); // called
    svc.simulateVendors(w.id); // quote
    const quotes = svc.listQuotes({ leadId: lead.id });
    expect(quotes).toHaveLength(1);
    expect(svc.listLeads({ weddingId: w.id })[0].status).toBe("quote_shared");

    // 4. booking
    const booking = svc.acceptQuote(quotes[0].id, "bride");
    expect(booking.contractAmount).toBe(quotes[0].totals.total);
    expect(svc.getVendor(vendor.id).blockedDates).toContain("2027-12-10"); // availability sync
    expect(svc.listLeads({ weddingId: w.id })[0].status).toBe("booked");
    const state1 = svc.weddingState(w.id);
    expect(state1.progress.finalized).toContain("caterer");
    expect(state1.budget.lines.find((l) => l.bucket === "catering")!.committed).toBe(booking.contractAmount);

    // 5. payment request → approval → pay (held) → release
    svc.simulateVendors(w.id); // vendor raises booking advance
    const [pr] = svc.listPaymentRequests({ weddingId: w.id });
    expect(pr.status).toBe("requested");
    const primary = svc.actorFor(w.id, "primary_contact");
    if (pr.amount > 100_000) expect(() => svc.paymentAction(pr.id, "approve", primary)).toThrow(/limit/);
    const owner = svc.actorFor(w.id, "owner");
    svc.paymentAction(pr.id, "approve", owner);
    expect(() => svc.paymentAction(pr.id, "pay", owner)).toThrow(/method/);
    const held = svc.paymentAction(pr.id, "pay", owner, "upi");
    expect(held.status).toBe("paid_held");
    expect(held.payment?.receiptNo).toBeTruthy();
    const released = svc.paymentAction(pr.id, "confirm_milestone", owner);
    expect(released.payout!.net).toBe(released.amount - released.payout!.commission - released.payout!.fee);

    const state2 = svc.weddingState(w.id);
    expect(state2.budget.totals.paid).toBe(pr.amount);
    expect(state2.settlement.paidBride).toBe(pr.amount);
  });

  it("seeded demo weddings compute state without errors", () => {
    for (const id of ["wed_demo_hindu", "wed_demo_muslim"]) {
      const s = svc.weddingState(id);
      expect(s.progress.applicable.length).toBeGreaterThan(5);
      expect(s.nextActions.length).toBeGreaterThan(0);
    }
    const hindu = svc.weddingState("wed_demo_hindu");
    expect(hindu.suggestions.some((s) => s.key.startsWith("sla:"))).toBe(true);
    expect(hindu.suggestions.some((s) => s.key === "payments_pending")).toBe(true);
  });

  it("AI call campaign writes structured outcomes and respects do-not-call", () => {
    const { guests } = svc.listGuests("wed_demo_hindu");
    svc.updateGuest("wed_demo_hindu", guests[0].id, { doNotCall: true });
    const c = svc.runCampaign("wed_demo_hindu", { eventIds: [], guestIds: [] });
    expect(c.guestIds).not.toContain(guests[0].id);
    expect(Object.values(c.results).reduce((a, b) => a + b, 0)).toBe(c.guestIds.length);
    const after = svc.listGuests("wed_demo_hindu").guests;
    expect(after.filter((g) => g.lastCall).length).toBeGreaterThan(0);
  });
});
