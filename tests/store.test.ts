import { describe, expect, it } from "vitest";

// The persistence layer: optimistic writes replay on conflict, so concurrent requests never
// silently overwrite each other (Part B §21.4), and demo resets never touch real weddings.
describe("store", () => {
  it("transactions retry on a write conflict and keep both changes", async () => {
    const store = await import("@/server/store");
    store.resetDB();
    let ran = 0;
    const a = store.transaction(async () => {
      ran++;
      store.mutate((db) => db.feedback.push({ id: `a${ran}`, type: "idea", area: "x", message: "first", status: "new", public: false, votes: 0, createdAt: "" }));
      await new Promise((r) => setTimeout(r, 20));
    });
    const b = store.transaction(() => store.mutate((db) => db.feedback.push({ id: "b", type: "idea", area: "x", message: "second", status: "new", public: false, votes: 0, createdAt: "" })));
    await Promise.all([a, b]);
    const ids = store.readDB().feedback.map((f) => f.id);
    expect(ids).toContain("b");
    expect(ids.some((i) => i.startsWith("a"))).toBe(true);
    expect(ran).toBe(2); // the slower one was replayed on fresh data
  });

  it("resetting the demo keeps real weddings", async () => {
    const store = await import("@/server/store");
    const svc = await import("@/server/services");
    const w = svc.createWedding({ bride: "A", groom: "B", traditionIds: ["hindu"], communityIds: [] });
    svc.updateGuest("wed_demo_hindu", svc.listGuests("wed_demo_hindu").guests[0].id, { name: "Changed" });
    store.mutate((db) => store.refreshDemo(db));
    expect(svc.getWedding(w.id).wedding.id).toBe(w.id);
    expect(svc.listGuests("wed_demo_hindu").guests.some((g) => g.name === "Changed")).toBe(false);
  });
});

describe("one source of truth (Part B §21.3): the same numbers on every screen", () => {
  it("home, events, guests, menu and budget agree", async () => {
    const svc = await import("@/server/services");
    const planning = await import("@/server/planning");
    const s = svc.weddingState("wed_demo_hindu");
    const enabled = s.events.filter((e) => e.enabled).map((e) => e.id).sort();
    expect(s.eventCards.map((c) => c.event.id).sort()).toEqual(enabled);
    expect(s.headcounts.map((h) => h.eventId).sort()).toEqual(enabled);
    expect(s.capacity.map((c) => c.eventId).sort()).toEqual(enabled);
    const menus = planning.menuState("wed_demo_hindu");
    expect(menus.menus.every((m) => enabled.includes(m.event.id))).toBe(true);
    for (const m of menus.menus) {
      const h = s.headcounts.find((x) => x.eventId === m.event.id)!;
      expect(m.plates.confirmedHeads).toBe(h.confirmedHeads);
      expect(s.menus.find((x) => x.eventId === m.event.id)!.cost.total).toBe(m.cost.total);
    }
    const tasksDone = s.tasks.filter((t) => t.status === "done").length;
    expect(tasksDone).toBeGreaterThan(0);
    // turning an event off removes it everywhere
    const sangeet = s.events.find((e) => e.templateKey === "sangeet")!;
    svc.updateEvent("wed_demo_hindu", sangeet.id, { enabled: false });
    const s2 = svc.weddingState("wed_demo_hindu");
    expect(s2.headcounts.some((h) => h.eventId === sangeet.id)).toBe(false);
    expect(s2.menus.some((m) => m.eventId === sangeet.id)).toBe(false);
    expect(planning.menuState("wed_demo_hindu").menus.some((m) => m.event.id === sangeet.id)).toBe(false);
    svc.updateEvent("wed_demo_hindu", sangeet.id, { enabled: true });
  });

  it("finalizing a vendor ticks its task; un-finalizing reopens it", async () => {
    const svc = await import("@/server/services");
    const task = () => svc.weddingState("wed_demo_hindu").tasks.find((t) => t.templateKey === "book_makeup")!;
    expect(task().status).not.toBe("done");
    svc.setDecision("wed_demo_hindu", "makeup", { decision: "yes", vendorName: "Aunty's salon", contractAmount: 80_000 });
    expect(task().status).toBe("done");
    svc.setDecision("wed_demo_hindu", "makeup", { decision: "looking" });
    expect(task().status).toBe("todo");
  });

  it("family quota: guests beyond the quota wait for the couple", async () => {
    const svc = await import("@/server/services");
    const karan = svc.weddingState("wed_demo_hindu").contacts.find((c) => c.name.startsWith("Karan"))!;
    const viewer = { role: "family" as const, contactId: karan.id, name: karan.name, side: karan.side, via: "demo" as const, readOnly: false };
    const before = svc.listGuests("wed_demo_hindu", viewer).guests;
    expect(before.every((g) => g.addedByContactId === karan.id)).toBe(true);
    const r = svc.addGuests("wed_demo_hindu", Array.from({ length: 40 }, (_, i) => ({ name: `Friend ${i}`, plusOnes: 0 })), viewer);
    expect(r.overQuota).toBeGreaterThan(0);
    expect(r.added.filter((g) => g.approval === "pending").length).toBe(r.overQuota);
    expect(r.added.every((g) => g.side === "groom")).toBe(true);
    // a family member cannot edit someone else's guest
    const other = svc.listGuests("wed_demo_hindu").guests.find((g) => g.addedByContactId !== karan.id)!;
    expect(() => svc.updateGuest("wed_demo_hindu", other.id, { name: "x" }, viewer)).toThrow(/only/);
  });
});
