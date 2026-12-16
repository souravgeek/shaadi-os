import { describe, expect, it } from "vitest";
import { cascadeNotices, schedule } from "@/domain/dayof";
import { checkEvents, toggleImpact } from "@/domain/eventChecks";
import { parseTable, prepareImport } from "@/domain/guestImport";
import { menuCost, menuWarnings, plateCount } from "@/domain/menu";
import { can, visibleSections } from "@/domain/permissions";
import { lookupPincodeLocal, pincodeError, validPincode } from "@/domain/pincode";
import { autoAllocate, demandGrid, householdsNeedingStay, roomingDiff, roomsFor } from "@/domain/stay";
import { sunsetIST } from "@/domain/sun";
import { inrShort } from "@/lib/format";
import type { Guest, HotelBlock } from "@/domain/types";
import { event, guest } from "./fixtures";

describe("menu planner: plates are computed, never typed", () => {
  const ev = event({ id: "e1" });
  const g = (p: Partial<Guest>) => guest({ ...p });
  const guests = [g({ id: "a", plusOnes: 3, kids: 2, dietary: "jain" }), g({ id: "b", plusOnes: 1, dietary: "non_veg" }), g({ id: "c", plusOnes: 0 }), g({ id: "d", approval: "pending" })];
  const invites = [
    { guestId: "a", eventId: "e1", rsvp: "confirmed" as const },
    { guestId: "b", eventId: "e1", rsvp: "declined" as const },
  ];
  it("confirmed heads, kids at half a plate, a share of pending, pending-quota guests excluded", () => {
    const p = plateCount(ev, guests, invites, { unconfirmedPct: 50, staffMeals: 10 });
    expect(p.confirmedHeads).toBe(4);
    // a: 2 adults + 2 kids × 0.5 = 3; c pending: 1 × 0.5 = 0.5 → 3.5 → 4
    expect(p.guestPlates).toBe(4);
    expect(p.byDiet.jain).toBe(4);
    expect(p.byDiet.non_veg).toBeUndefined();
    expect(p.staffMeals).toBe(10);
  });
  it("cost engine adds wastage, service, crockery, staff meals and GST", () => {
    const c = menuCost({ itemIds: ["dal_makhani", "jeera_rice"], wastagePct: 10, bar: "none", staffMeals: 2 }, { guestPlates: 100, kids: 0 });
    expect(c.foodPerPlate).toBe(100);
    expect(c.platesWithWastage).toBe(110);
    expect(c.total).toBe(Math.round((11000 + 880 + 6600 + 700) * 1.18));
  });
  it("warns when Jain guests have no Jain main, and blocks a bar at an alcohol-free event", () => {
    const p = plateCount(ev, guests, invites);
    const w = menuWarnings({ itemIds: ["dal_makhani"], bar: "bar" }, p, { alcohol: false, food: ["veg"] }, true);
    expect(w.some((x) => x.includes("Jain"))).toBe(true);
    expect(w.some((x) => x.includes("alcohol-free"))).toBe(true);
  });
});

describe("rooms: demand from guests, allocation keeps households together", () => {
  const mk = (id: string, group: string, plusOnes: number, extra: Partial<Guest> = {}) => guest({ id, group, plusOnes, needsStay: true, arrival: "2027-03-08", departure: "2027-03-11", ...extra });
  const guests = [mk("1", "Kapoor", 3, { elder: true }), mk("2", "Kapoor", 0), mk("3", "Sethi", 1), mk("4", "Rao", 1, { side: "groom" }), guest({ id: "5", needsStay: false })];
  const hotels: HotelBlock[] = [
    { id: "h1", weddingId: "w1", name: "Near", roomType: "D", rooms: 2, ratePerNight: 1, checkIn: "2027-03-07", checkOut: "2027-03-12", payer: "bride", distanceKm: 1 },
    { id: "h2", weddingId: "w1", name: "Far", roomType: "D", rooms: 1, ratePerNight: 1, checkIn: "2027-03-07", checkOut: "2027-03-12", payer: "groom", distanceKm: 9 },
  ];
  it("groups households and computes rooms per night with the shortfall", () => {
    const hh = householdsNeedingStay(guests);
    expect(hh.map((h) => h.key).sort()).toEqual(["Kapoor", "Rao", "Sethi"]);
    expect(hh.find((h) => h.key === "Kapoor")!.people).toBe(5);
    expect(roomsFor(5)).toBe(2);
    const grid = demandGrid(hh, hotels);
    const night = grid.find((r) => r.night === "2027-03-08")!;
    expect(night.demand).toBe(4);
    expect(night.supply).toBe(3);
    expect(night.short).toBe(1);
  });
  it("auto-allocate: elders first at the nearest hotel, never split, manual moves kept", () => {
    const hh = householdsNeedingStay(guests);
    let n = 0;
    const { allocations, unplaced } = autoAllocate(hh, hotels, [], () => `a${++n}`, "w1");
    // the elder household goes first, to the nearest hotel, and is not split (2 rooms there)
    expect(allocations.filter((a) => a.household === "Kapoor").map((a) => a.hotelId)).toEqual(["h1"]);
    // 4 rooms needed, 3 blocked: exactly one household waits, nobody is split
    expect(unplaced).toHaveLength(1);
    expect(new Set(allocations.map((a) => a.household)).size).toBe(allocations.length);
    const manual = [{ id: "m", weddingId: "w1", hotelId: "h2", household: "Rao", people: 2, from: "2027-03-08", to: "2027-03-11", manual: true }];
    const again = autoAllocate(hh, hotels, manual, () => `b${++n}`, "w1");
    expect(again.allocations.find((a) => a.household === "Rao")!.hotelId).toBe("h2");
    expect(again.unplaced.map((u) => u.key)).toEqual(["Sethi"]);
  });
  it("rooming list diff shows what changed since it was sent", () => {
    expect(roomingDiff(["a", "b"], ["b", "c"])).toEqual({ added: ["c"], removed: ["a"] });
  });
});

describe("day-of delay cascade", () => {
  const blocks = [
    { id: "1", title: "Baraat", start: "19:00", durationMin: 45, categoryId: "band_baraat" },
    { id: "2", title: "Jaimala", start: "20:05", durationMin: 25, categoryId: "photographer" },
    { id: "3", title: "Dinner", start: "20:30", durationMin: 120, categoryId: "caterer" },
    { id: "4", title: "Pheras", start: "23:30", durationMin: 120 },
  ];
  it("a 40-minute delay shifts that block and everything after it", () => {
    const s = schedule(blocks.map((b) => (b.id === "1" ? { ...b, delayMin: 40 } : b)));
    expect(s.map((x) => x.actual)).toEqual(["19:40", "20:45", "21:10", "00:10"]);
  });
  it("queues a notice for each later vendor", () => {
    const n = cascadeNotices(blocks, "1", 40, (c) => c);
    expect(n.map((x) => x.to)).toEqual(["band_baraat", "photographer", "caterer"]);
    expect(n[2].text).toContain("21:10");
  });
});

describe("event checks", () => {
  it("flags overlaps, outdoor music after 10 pm, long gaps and past dates", () => {
    const evs = [
      event({ id: "a", name: "Haldi", date: "2027-03-09", startTime: "10:00", endTime: "13:00" }),
      event({ id: "b", name: "Mehendi", date: "2027-03-09", startTime: "12:00", endTime: "17:00" }),
      event({ id: "c", name: "Sangeet", date: "2027-03-09", startTime: "19:30", endTime: "23:30", venueType: "farmhouse" }),
      event({ id: "d", name: "Reception", date: "2027-03-14", startTime: "19:30", endTime: "23:00" }),
      event({ id: "e", name: "Roka", date: "2020-01-01" }),
    ];
    const msgs = checkEvents(evs, { traditionIds: ["hindu"], today: "2026-12-16" }).map((c) => c.message).join("\n");
    expect(msgs).toMatch(/Haldi.*Mehendi.*overlap/);
    expect(msgs).toMatch(/10 pm/);
    expect(msgs).toMatch(/5 days between Sangeet and Reception/);
    expect(msgs).toMatch(/in the past/);
  });
  it("Maghrib is flagged for Muslim events that run through sunset", () => {
    const nikah = event({ name: "Nikah", city: "hyderabad", date: "2027-07-04", startTime: "16:30", endTime: "19:00" });
    expect(checkEvents([nikah], { traditionIds: ["muslim"], today: "2026-12-16", muslim: true }).some((c) => c.message.includes("Maghrib"))).toBe(true);
    const sunset = sunsetIST("2027-07-04", 17.385, 78.4867);
    expect(sunset >= "18:45" && sunset <= "19:05").toBe(true);
  });
  it("toggle impact names meals, vendors only this event needs, and money", () => {
    const cocktail = event({ id: "x", guestsBride: 70, guestsGroom: 70, vendorCategories: ["venue", "caterer", "dj_sound"] });
    const other = event({ vendorCategories: ["venue", "caterer"] });
    expect(toggleImpact(cocktail, [cocktail, other], 1500)).toEqual({ meals: 140, vendors: ["dj_sound"], amount: 210_000 });
  });
});

describe("roles change what you can do (Part D §29.3)", () => {
  it("matrix", () => {
    expect(can("owner", "vendors.accept")).toBe(true);
    expect(can("coordinator", "vendors.accept")).toBe(false);
    expect(can("coordinator", "vendors.finalize")).toBe(false);
    expect(can("coordinator", "menu.freeze")).toBe(false);
    expect(can("coordinator", "guests.export")).toBe(false);
    expect(can("primary_contact", "payments.approve")).toBe(true);
    expect(can("primary_contact", "settings")).toBe(false);
    expect(can("family", "budget.view")).toBe(false);
    expect(can("family", "guests.edit_own")).toBe(true);
    expect(can("family", "guests.view_all")).toBe(false);
    expect(can("admin", "settings")).toBe(false);
  });
  it("hides sections instead of disabling them", () => {
    expect(visibleSections("family")).not.toContain("budget");
    expect(visibleSections("family")).not.toContain("documents");
    expect(visibleSections("owner")).toContain("budget");
  });
});

describe("pincodes and formats", () => {
  it("validates six digits", () => {
    expect(validPincode("302001")).toBe(true);
    expect(validPincode("12345")).toBe(false);
    expect(validPincode("abcdef")).toBe(false);
    expect(validPincode("012345")).toBe(false);
    expect(pincodeError("12345")).toMatch(/six digits/);
    expect(pincodeError("12a456")).toMatch(/digits only/);
  });
  it("resolves bundled areas and postal circles offline", () => {
    expect(lookupPincodeLocal("302001")?.state).toBe("Rajasthan");
    expect(lookupPincodeLocal("500081")?.area).toMatch(/HITEC/);
    expect(lookupPincodeLocal("411001")?.state).toMatch(/Maharashtra/);
  });
  it("money: lakh in tiles, full grouping below a lakh, never k", () => {
    expect(inrShort(4_500_000)).toBe("₹45 L");
    expect(inrShort(24_200)).toBe("₹24,200");
    expect(inrShort(12_00_00_000)).toBe("₹12 Cr");
  });
});

describe("guest import", () => {
  it("parses pasted sheets and flags duplicates by phone and by name in a household", () => {
    const rows = parseTable("Name,Phone,Household,Side\nNeha Arora,+91 98110 00001,Arora,bride\nNeha  Arora,,Arora,bride\nRavi Rao,9811000001,Rao,groom\n,123,,\n");
    const out = prepareImport(rows, [guest({ name: "Amit Shah", phone: "+91 90000 00000", group: "Shah" })]);
    expect(out).toHaveLength(4);
    expect(out[0].duplicateOf).toBeUndefined();
    expect(out[1].duplicateOf).toBe("Neha Arora");
    expect(out[2].duplicateOf).toBe("Neha Arora");
    expect(out[3].reason).toBe("No name");
    expect(out[2].guest.side).toBe("groom");
  });
});
