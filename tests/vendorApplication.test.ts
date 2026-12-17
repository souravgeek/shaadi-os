import { beforeEach, describe, expect, it } from "vitest";
import { emptyProfile, restoreDraft, startingPrice, type Profile } from "@/domain/vendorApplication";
import { listListings, shortlistPartner } from "@/server/listings";
import { createWedding } from "@/server/services";
import { mutate, refreshDemo, resetDB } from "@/server/store";
import { myApplication, partnerMatches, reviewApplication, submitApplication, withdrawApplication } from "@/server/vendorApplications";

const owner = { userId: "applicant" };
const browser = { ownerKeyHash: "other-device" };
const profile: Profile = {
  ...emptyProfile(), business: "Gulmohar", category: "caterer", city: "jaipur", pincode: "302001",
  capacity: "500", areas: ["udaipur"], blockedDates: ["2031-11-17"], specialties: ["Jain"],
  contact: "Aditi", phone: "98765 43210", email: "ADITI@example.com",
  about: "We cater traditional vegetarian wedding breakfasts.", portfolio: "https://example.com/work",
  packages: [{ name: "Classic", price: "1200", includes: "Buffet with staff" }],
};
const input = { profile, revision: 0, consent: true };
const matches = () => partnerMatches("caterer", "jaipur", [], 500);
const approve = (id: string, revision = 1) => reviewApplication(id, { revision, decision: "approved", feedback: "" });

describe("vendor onboarding", () => {
  beforeEach(() => resetDB());

  it("restores partial edits without replacing private contacts or trusting malformed drafts", () => {
    const draft = { ...profile, email: "spoof@example.com", phone: "", travel: "Within Jaipur" };
    expect(restoreDraft(profile, draft)).toEqual({ ...profile, travel: "Within Jaipur" });
    expect(restoreDraft(emptyProfile(), draft)?.email).toBe("");
    expect(restoreDraft(profile, { ...draft, packages: [null] })).toBeNull();
    expect(restoreDraft(profile, { ...draft, category: "constructor" })).toBeNull();
  });

  it("keeps identity and moderation server-controlled and isolates applications across owners", () => {
    const forged = { ...input, userId: owner.userId, status: "approved", profile: { ...profile, verified: true } };
    const row = submitApplication(browser, forged);
    expect(row.status).toBe("pending");
    expect(row).not.toHaveProperty("ownerKeyHash");
    expect(row.profile).not.toHaveProperty("verified");
    expect(myApplication(owner)).toBeNull();
    expect(myApplication(browser)).toEqual(row);
    expect(() => withdrawApplication(owner, 1)).toThrow();
    expect(matches()).toEqual([]);
  });

  it("normalises business contacts and prevents duplicate phone/service pairs", () => {
    const row = submitApplication(owner, input);
    expect(row.profile.phone).toBe("+919876543210");
    expect(row.profile.email).toBe("aditi@example.com");
    expect(() => submitApplication(browser, { ...input, profile: { ...profile, phone: "+919876543210" } })).toThrow(/already/);
  });

  it("validates consent, price, service-specific fields and links on the server", () => {
    expect(() => submitApplication(owner, { ...input, consent: false })).toThrow(/Confirm/);
    for (const patch of [
      { capacity: "0" }, { packages: [] }, { specialties: ["Drone"] }, { portfolio: "javascript:alert(1)" },
      { blockedDates: ["2031-02-29"] }, { phone: "invalid" }, { areas: ["jaipur"] },
      { packages: [{ ...profile.packages[0], price: "-1" }] },
    ]) expect(() => submitApplication(owner, { ...input, profile: { ...profile, ...patch } })).toThrow();
    expect(myApplication(owner)).toBeNull();
  });

  it("drops hidden package and capacity values on a custom photography quote", () => {
    const row = submitApplication(owner, { ...input, profile: { ...profile, category: "photographer", specialties: [], quoteOnly: true } });
    expect(row.profile.packages).toEqual([]);
    expect(row.profile.capacity).toBe("");
    expect(startingPrice(row.profile)).toBeUndefined();
  });

  it("requires feedback, rejects stale actions and sends edited listings back through review", () => {
    const { id } = submitApplication(owner, input);
    expect(() => reviewApplication(id, { revision: 1, decision: "changes", feedback: "" })).toThrow(/Explain/);
    reviewApplication(id, { revision: 1, decision: "changes", feedback: "Add travel terms" });
    expect(myApplication(owner)?.feedback).toBe("Add travel terms");
    expect(() => approve(id, 2)).toThrow();
    expect(() => submitApplication(owner, { ...input, revision: 1 })).toThrow(/changed/);
    submitApplication(owner, { ...input, revision: 2, profile: { ...profile, travel: "Included" } });
    expect(() => approve(id, 1)).toThrow(/changed/);
    approve(id, 3);
    expect(matches()).toHaveLength(1);
    expect(submitApplication(owner, { ...input, revision: 4 }).status).toBe("pending");
    expect(matches()).toHaveLength(0);
  });

  it("matches approved services by area, dates and capacity across demo resets", () => {
    approve(submitApplication(owner, input).id);
    mutate(db => refreshDemo(db));
    expect(matches()).toHaveLength(1);
    expect(JSON.stringify(matches())).not.toMatch(/contact|email|pincode|blockedDates|userId|feedback|ownerKeyHash/);
    expect(partnerMatches("caterer", "udaipur", [], 499)).toHaveLength(1);
    expect(partnerMatches("caterer", "udaipur", ["2031-11-17"], 499)).toEqual([]);
    expect(partnerMatches("caterer", "jaipur", [], 501)).toEqual([]);
    expect(partnerMatches("caterer", "delhi", [], 200)).toEqual([]);
    expect(partnerMatches("venue", "jaipur", [], 200)).toEqual([]);
  });

  it("keeps contact details out of stored shortlists and removes access on withdrawal", () => {
    const w = createWedding({ traditionIds: ["hindu"], communityIds: [] });
    const { id } = submitApplication(owner, input);
    const save = (wid = w.id) => shortlistPartner(wid, id, { name: "Owner", role: "owner", via: "owner", readOnly: false });
    expect(() => save()).toThrow();
    approve(id);
    expect(() => save("wed_demo_hindu")).toThrow();
    expect(save()).not.toHaveProperty("phone");
    save();
    expect(listListings(w.id)).toHaveLength(1);
    expect(listListings(w.id)[0].phone).toBe("+919876543210");
    expect(() => withdrawApplication(owner, 1)).toThrow();
    withdrawApplication(owner, 2);
    expect(listListings(w.id)[0].phone).toBeUndefined();
    expect(matches()).toEqual([]);
    expect(() => save()).toThrow();
  });
});
