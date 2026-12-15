import { describe, expect, it } from "vitest";
import { headcount, indexInvites, isInvited, parseGuestCsv, setGroupInvite, setInvite, setRsvp } from "@/domain/guests";
import { simulateCall } from "@/domain/callSim";
import { event, guest } from "./fixtures";

describe("guest x event matrix", () => {
  const mehendi = event({ name: "Mehendi", guestsBride: 2, guestsGroom: 2 });
  const sharmas = [guest({ group: "Sharma", plusOnes: 1 }), guest({ group: "Sharma", plusOnes: 2, side: "groom" })];
  const solo = guest({ group: "Friends" });
  const guests = [...sharmas, solo];

  it("everyone is invited to every event by default", () => {
    const h = headcount(mehendi, guests, []);
    expect(h.invitedGuests).toBe(3);
    expect(h.invitedHeads).toBe(2 + 3 + 1);
    expect(h.pending).toBe(3);
    expect(h.bride).toBe(3);
    expect(h.groom).toBe(3);
  });

  it("toggling one cell off removes only that guest from that event", () => {
    const o = setInvite([], solo.id, mehendi.id, false);
    expect(isInvited(indexInvites(o), solo.id, mehendi.id)).toBe(false);
    expect(isInvited(indexInvites(o), solo.id, "other_event")).toBe(true);
    expect(headcount(mehendi, guests, o).invitedHeads).toBe(5);
  });

  it("group toggle affects the whole family and can be reverted", () => {
    let o = setGroupInvite([], guests, "Sharma", mehendi.id, false);
    expect(headcount(mehendi, guests, o).invitedGuests).toBe(1);
    o = setGroupInvite(o, guests, "Sharma", mehendi.id, true);
    expect(headcount(mehendi, guests, o).invitedGuests).toBe(3);
    expect(o).toHaveLength(2); // one override per cell, no duplicates
  });

  it("confirmed headcount uses attendingCount when given, else 1 + plus-ones", () => {
    let o = setRsvp([], sharmas[0].id, mehendi.id, "confirmed"); // 2 heads
    o = setRsvp(o, sharmas[1].id, mehendi.id, "confirmed", 1); // only 1 coming
    o = setRsvp(o, solo.id, mehendi.id, "declined");
    const h = headcount(mehendi, guests, o);
    expect(h.confirmedHeads).toBe(3);
    expect(h.declined).toBe(1);
    expect(h.pending).toBe(0);
  });

  it("uninviting clears the RSVP for that cell", () => {
    let o = setRsvp([], solo.id, mehendi.id, "confirmed");
    o = setInvite(o, solo.id, mehendi.id, false);
    o = setInvite(o, solo.id, mehendi.id, true);
    expect(headcount(mehendi, [solo], o).confirmedHeads).toBe(0);
  });

  it("CSV import with and without header", () => {
    expect(parseGuestCsv("name,phone,side,plusOnes\nAmit,98,groom,2")[0]).toMatchObject({ name: "Amit", side: "groom", plusOnes: 2 });
    expect(parseGuestCsv("Riya,99,bride,cousin,Kapoor,Delhi,veg,1")[0]).toMatchObject({ name: "Riya", group: "Kapoor", plusOnes: 1 });
  });

  it("simulated AI call is deterministic and always discloses it is automated", () => {
    const g = guest({ name: "Neha", plusOnes: 1 });
    const a = simulateCall(g, [mehendi], "Ananya & Rohan", "c1");
    const b = simulateCall(g, [mehendi], "Ananya & Rohan", "c1");
    expect(a).toEqual(b);
    if (a.outcome !== "no_answer") expect(a.transcript[0]).toMatch(/automated/);
  });
});
