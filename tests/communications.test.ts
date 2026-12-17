import { beforeEach, describe, expect, it } from "vitest";
import { defaultDraft, dueOn, message, plan } from "@/domain/communications";
import { addDays } from "@/domain/dates";
import { visibleSections } from "@/domain/permissions";
import { getBrief, getHub, runScheduledTests, updateHub } from "@/server/communications";
import { createWedding, deleteWedding } from "@/server/services";
import { mutate, readDB, refreshDemo, resetDB, transaction } from "@/server/store";

const id = "wed_demo_hindu";
const other = "wed_demo_muslim";
const execute = (action: Parameters<typeof updateHub>[1]) => transaction(() => updateHub(id, action, "Tester"));

describe("Communication Hub", () => {
  beforeEach(() => resetDB());

  it("shows only campaign roles the hub and keeps numbers and private keys off the client", () => {
    for (const role of ["owner", "primary_contact", "coordinator"] as const) expect(visibleSections(role)).toContain("communications");
    for (const role of ["family", "admin"] as const) expect(visibleSections(role)).not.toContain("communications");
    const brief = JSON.stringify(getBrief(id));
    expect(brief).not.toMatch(/phone|inviteKeyHash|ownerKeyHash|\+91 /);
  });

  it("previews only assigned tasks and limits payment reminders to approvers", () => {
    const data = getBrief(id);
    const [owner, family] = [data.planners[0], data.planners.find(p => p.planner?.role === "family")!];
    data.planners = [owner, family];
    owner.planner!.tasks = ["Only the owner"];
    family.planner!.tasks = ["Only the family"];
    data.payments = ["Payment request"];
    const draft = defaultDraft(data, "tasks");
    const { targets } = plan(data, draft);
    expect(message(data, draft, targets[1])).toContain("Only the family");
    expect(message(data, draft, targets[1])).not.toContain("Only the owner");
    expect(plan(data, defaultDraft(data, "payments")).targets.map(t => t.person.id)).toEqual([owner.id]);
  });

  it("suppresses pending approvals, shared blocked numbers and duplicate contacts", () => {
    mutate(db => {
      const guests = db.guests.filter(g => g.weddingId === id);
      guests[0].phone = "+91 98123 45678";
      guests[0].doNotCall = true;
      guests[1].phone = "9812345678";
      guests[2].approval = "pending";
      guests[3].phone = guests[4].phone = "9844455566";
      guests[5].phone = undefined;
    });
    const data = getBrief(id);
    const ids = readDB().guests.filter(g => g.weddingId === id).map(g => g.id);
    const result = plan(data, defaultDraft(data, "call"));
    const selected = result.targets.map(t => t.person.id);
    for (const i of [0,1,2,4,5]) expect(selected).not.toContain(ids[i]);
    expect(selected).toContain(ids[3]);
    expect(result.skipped["Do not call"]).toBeGreaterThanOrEqual(2);
  });

  it("filters follow-ups per event and leaves actual answers and guest records untouched", async () => {
    const data = getBrief(id);
    const person = data.guests.find(p => !p.blocked && p.destination !== null)!;
    const [first, second, third] = data.events;
    mutate(db => {
      // Isolate this guest so the campaign-wide headcounts reflect just this invitation.
      db.guests = db.guests.filter(g => g.weddingId !== id || g.id === person.id);
      db.invites = db.invites.filter(i => i.guestId !== person.id);
      db.invites.push(
        { weddingId: id, guestId: person.id, eventId: first.id, invited: false },
        { weddingId: id, guestId: person.id, eventId: second.id, rsvp: "confirmed" },
        { weddingId: id, guestId: person.id, eventId: third.id, rsvp: "maybe" },
      );
    });
    const before = readDB();
    const draft = defaultDraft(data, "followup");
    draft.eventIds = [first.id, second.id, third.id];
    draft.language = "hi";
    const t = plan(getBrief(id), draft).targets.find(t => t.person.id === person.id)!;
    expect(t.events.map(e => e.id)).toEqual([third.id]);
    expect(message(data, draft, t)).toContain("automated calling assistant");
    const result = await execute({ action: "test", draft });
    expect(result.reports[0].results.map(r => r.id)).toEqual([person.id]);
    expect(Object.keys(result.reports[0].attendance).every(key => key === third.id)).toBe(true);
    expect(readDB().invites).toEqual(before.invites);
    expect(readDB().guests).toEqual(before.guests);
    expect(getHub(other).reports).toEqual([]);
  });

  it("rejects invalid events, hours and dates, and never defaults an empty guest selection to everyone", async () => {
    for (const eventIds of [[], [getBrief(other).events[0].id]]) {
      await expect(execute({ action: "test", draft: { ...defaultDraft(getBrief(id), "invite"), eventIds } })).rejects.toThrow();
    }
    await expect(execute({ action: "save", schedule: { enabled: ["progress"], hour: 20 } })).rejects.toThrow();
    await expect(execute({ action: "rehearse", date: "2027-02-30" })).rejects.toThrow();
    expect(getHub(id).reports).toHaveLength(0);
  });

  it("keeps rehearsals separate from daily runs and handles concurrent scheduler retries", async () => {
    await execute({ action: "save", schedule: { enabled: ["progress","call"], hour: 11 } });
    const date = addDays(getBrief(id).mainDate!, -21);
    const rehearse = await execute({ action: "rehearse", date });
    expect(rehearse.reports.map(r => r.template)).toEqual(["progress","call"]);
    expect(rehearse.lastRun).toEqual({});
    const run = (time: string) => runScheduledTests(new Date(date + "T" + time + ":00+05:30"));
    expect(await run("10:59")).toBe(0);
    expect(await run("20:00")).toBe(0);
    expect((await Promise.all([run("11:00"), run("11:00")])).sort()).toEqual([0, 2]);
    expect(await run("19:30")).toBe(0);
    expect(getHub(id).reports).toHaveLength(4);
    expect(dueOn(getBrief(id), rehearse.schedule, addDays(date, 1)).map(m => m.template)).toEqual(["progress"]);
  });

  it("removes data on wedding deletion and only resets demos during demo refresh", async () => {
    const w = createWedding({ bride: "A", groom: "B", traditionIds: ["hindu"], communityIds: [] });
    for (const key of [w.id, id]) updateHub(key, { action: "save", schedule: { enabled: ["progress"], hour: 10 } }, "Tester");
    mutate(db => refreshDemo(db));
    expect(getHub(id).schedule.enabled).toEqual([]);
    expect(getHub(w.id).schedule.enabled).toEqual(["progress"]);
    deleteWedding(w.id);
    expect(readDB().communications).toHaveLength(0);
  });
});
