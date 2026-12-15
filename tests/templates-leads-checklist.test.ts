import { describe, expect, it } from "vitest";
import { resolveEvents, buildEvents } from "@/domain/templates";
import { canTransitionLead, slaBreached, validateNewLead, LeadError } from "@/domain/leads";
import { generateTasks, isBlocked } from "@/domain/checklist";
import { dateInsight } from "@/domain/dates";
import type { Lead } from "@/domain/types";
import { vendor } from "./fixtures";

describe("templates", () => {
  it("Hindu default includes vivah and pheras; regional overrides apply", () => {
    const keys = resolveEvents(["hindu"], []).map((e) => e.key);
    expect(keys).toContain("vivah");
    const bengali = resolveEvents(["hindu"], ["hindu.bengali"]);
    expect(bengali.map((e) => e.key)).toContain("bou_bhaat");
    expect(bengali.map((e) => e.key)).not.toContain("haldi");
    expect(resolveEvents(["hindu"], ["hindu.tamil_iyer"]).find((e) => e.key === "vivah")?.name).toBe("Muhurtham");
  });

  it("Muslim Hyderabadi gets Jaloos and Dawat-e-Walima", () => {
    const ev = resolveEvents(["muslim"], ["muslim.hyderabadi"]);
    expect(ev.map((e) => e.key)).toContain("jaloos");
    expect(ev.find((e) => e.key === "walima")?.name).toBe("Dawat-e-Walima");
  });

  it("non-templated traditions fall back to generic", () => {
    expect(resolveEvents(["parsi"], []).map((e) => e.key)).toEqual(["engagement", "pre_wedding", "ceremony", "reception"]);
  });

  it("interfaith merges by key and flags ritual differences", () => {
    const ev = resolveEvents(["hindu", "muslim"], []);
    const mehendi = ev.filter((e) => e.key === "mehendi");
    expect(mehendi).toHaveLength(1);
    expect(mehendi[0].ritualDifference).toBeUndefined();
    expect(ev.find((e) => e.key === "nikah")?.ritualDifference).toMatch(/Muslim/);
    expect(ev.find((e) => e.key === "pheras")?.ritualDifference).toMatch(/Hindu/);
  });

  it("buildEvents dates events from the main date and splits guests", () => {
    let i = 0;
    const ev = buildEvents({ weddingId: "w", traditionIds: ["hindu"], communityIds: [], mainDate: "2027-02-14", peakGuests: 400, newId: () => `e${i++}` });
    const mehendi = ev.find((e) => e.templateKey === "mehendi")!;
    expect(mehendi.date).toBe("2027-02-12");
    expect(mehendi.guestsBride + mehendi.guestsGroom).toBe(200);
  });
});

describe("leads", () => {
  const lead = (p: Partial<Lead>): Lead => ({
    id: "l1", weddingId: "w1", vendorId: "v1", categoryId: "venue", eventIds: [], guestCount: 100,
    budgetMin: 0, budgetMax: 0, callContactId: "c", consentId: "k", status: "sent",
    slaDueAt: "2026-12-16T10:00:00Z", createdAt: "2026-12-15T10:00:00Z", history: [], ...p,
  });

  it("forward-only transitions, lost from any open state, terminal is terminal", () => {
    expect(canTransitionLead("sent", "seen")).toBe(true);
    expect(canTransitionLead("sent", "quote_shared")).toBe(true);
    expect(canTransitionLead("quote_shared", "seen")).toBe(false);
    expect(canTransitionLead("called", "lost")).toBe(true);
    expect(canTransitionLead("booked", "lost")).toBe(false);
    expect(canTransitionLead("lost", "seen")).toBe(false);
  });

  it("SLA breach only when vendor has not called back in time", () => {
    expect(slaBreached(lead({}), "2026-12-16T09:00:00Z")).toBe(false);
    expect(slaBreached(lead({}), "2026-12-16T11:00:00Z")).toBe(true);
    const calledLate = lead({ status: "called", history: [{ from: "sent", to: "called", by: "v", at: "2026-12-17T00:00:00Z" }] });
    expect(slaBreached(calledLate, "2026-12-18T00:00:00Z")).toBe(true);
    const calledOnTime = lead({ status: "called", history: [{ from: "sent", to: "called", by: "v", at: "2026-12-15T12:00:00Z" }] });
    expect(slaBreached(calledOnTime, "2026-12-18T00:00:00Z")).toBe(false);
  });

  it("validation: consent, verification, duplicates, blocked date", () => {
    const v = vendor({ blockedDates: ["2027-02-14"] });
    const base = { consent: true, vendor: v, existingLeads: [], weddingId: "w1", requireVerified: true };
    const code = (fn: () => void) => { try { fn(); return null; } catch (e) { return (e as LeadError).code; } };
    expect(code(() => validateNewLead({ ...base, consent: false }))).toBe("no_consent");
    expect(code(() => validateNewLead({ ...base, vendor: vendor({ verified: false }) }))).toBe("unverified");
    expect(code(() => validateNewLead({ ...base, existingLeads: [lead({ vendorId: v.id })] }))).toBe("duplicate");
    expect(code(() => validateNewLead({ ...base, existingLeads: [lead({ vendorId: v.id, status: "lost" })] }))).toBeNull();
    expect(code(() => validateNewLead({ ...base, date: "2027-02-14" }))).toBe("unavailable");
  });
});

describe("checklist and dates", () => {
  it("works backward from the date and skips categories that don't apply", () => {
    let i = 0;
    const tasks = generateTasks({ weddingId: "w", traditionIds: ["hindu"], applicable: ["venue", "caterer"], mainDate: "2028-01-31", today: "2026-12-15", newId: () => `t${i++}` });
    const venue = tasks.find((t) => t.templateKey === "book_venue")!;
    expect(venue.dueDate).toBe("2027-05-06"); // T-270
    expect(tasks.some((t) => t.templateKey === "book_photographer")).toBe(false);
    expect(tasks.some((t) => t.templateKey === "set_budget")).toBe(true);
    expect(isBlocked(tasks.find((t) => t.templateKey === "book_caterer")!, tasks)).toBe(true);
  });

  it("compresses into the remaining window for late planners; nothing starts overdue", () => {
    let i = 0;
    const tasks = generateTasks({ weddingId: "w", traditionIds: ["muslim"], applicable: ["venue", "caterer", "officiant"], mainDate: "2027-02-13", today: "2026-12-15", newId: () => `t${i++}` });
    for (const t of tasks) if (t.dueDate) expect(t.dueDate >= "2026-12-15" || t.dueDate > "2027-02-13").toBe(true);
    const due = tasks.filter((t) => t.dueDate && t.dueDate <= "2027-02-13").map((t) => t.dueDate!);
    expect([...due].sort()).toEqual(due); // order preserved
  });

  it("date insight flags tradition-specific windows only", () => {
    expect(dateInsight("2027-02-20", ["muslim"]).conflicts.map((c) => c.label)).toContain("Ramzan");
    expect(dateInsight("2027-02-20", ["hindu"]).conflicts).toHaveLength(0);
    expect(dateInsight("2027-12-11", ["hindu"]).demandLabel).toBe("Peak season");
  });
});
