import { simulateCall } from "@/domain/callSim";
import { defaultDraft, dueOn, isCall, isPlanner, message, plan, templates, type Brief, type Draft, type HubState, type Report, type Schedule } from "@/domain/communications";
import { today } from "@/domain/dates";
import { indexInvites, isInvited, rsvpOf } from "@/domain/guests";
import { can, roleOf } from "@/domain/permissions";
import { fmtDay, inr } from "@/lib/format";
import { normalisePhone } from "./auth";
import { BadRequest } from "./errors";
import { weddingState } from "./services";
import { audit, mutate, newId, nowISO, readDB, transaction } from "./store";

export function getHub(id: string, db = readDB()): HubState {
  return db.communications.find(row => row.weddingId === id)
    ?? { weddingId: id, reports: [], schedule: { enabled: [], hour: 10 }, lastRun: {} };
}

export function getBrief(id: string): Brief {
  const db = readDB();
  const s = weddingState(id);
  const { wedding: w } = s;
  const events = s.events.filter(e => e.enabled).map(e => ({
    id: e.id, name: e.name, date: e.date, time: e.startTime || e.time, venue: e.venueName,
  }));
  const guests = db.guests.filter(g => g.weddingId === id && g.approval !== "pending");
  const invites = indexInvites(db.invites.filter(i => i.weddingId === id));
  const numbers = new Map<string, number>();
  function destination(phone?: string) {
    const number = normalisePhone(phone || "");
    if (!number) return null;
    if (!numbers.has(number)) numbers.set(number, numbers.size);
    return numbers.get(number)!;
  }
  const blocked = new Set(db.guests.filter(g => g.weddingId === id && g.doNotCall).map(g => destination(g.phone)).filter(n => n !== null));
  const tasks = s.tasks.filter(t => t.status !== "done").sort((a, b) => (a.dueDate || "9").localeCompare(b.dueDate || "9"));
  return {
    id, couple: `${w.coupleNames.bride} & ${w.coupleNames.groom}`, mainDate: w.mainDate, today: today(),
    progress: s.progress.pct, confirmed: s.rsvp.confirmedHeads, events,
    payments: s.upcomingPayments.map(p => [p.milestoneLabel, inr(p.amount), p.dueDate && fmtDay(p.dueDate)].filter(Boolean).join(" · ")),
    planners: s.contacts.map(c => ({
      id: c.id, name: c.name, side: c.side, language: c.language, destination: destination(c.whatsapp || c.phone), blocked: false,
      planner: {
        role: roleOf(c), payments: can(roleOf(c), "payments.approve", db.rolePolicy),
        tasks: tasks.filter(t => t.ownerContactId === c.id).map(t => t.dueDate ? `${t.title} · ${fmtDay(t.dueDate)}` : t.title),
      },
    })),
    guests: guests.map(g => {
      const invited = events.filter(e => isInvited(invites, g.id, e.id)).map(e => e.id);
      const number = destination(g.phone);
      return {
        id: g.id, name: g.name, side: g.side, language: g.language, destination: number,
        blocked: g.doNotCall || (number !== null && blocked.has(number)), invited,
        pending: invited.filter(e => ["pending", "maybe"].includes(rsvpOf(invites, g.id, e))),
        confirmed: invited.filter(e => rsvpOf(invites, g.id, e) === "confirmed"),
      };
    }),
  };
}

function validTemplate(value: unknown): value is Draft["template"] {
  return typeof value === "string" && Object.hasOwn(templates, value);
}

function checkDraft(d: Draft, data: Brief) {
  if (!d || !validTemplate(d.template) || typeof d.note !== "string" || d.note.length > 300 ||
      !["auto", "hi", "en"].includes(d.language) || !Array.isArray(d.eventIds) ||
      d.eventIds.length > data.events.length || d.eventIds.some(id => !data.events.some(e => e.id === id)) ||
      (!isPlanner(d.template) && !d.eventIds.length) ||
      !(isPlanner(d.template) ? ["all", "couple", "team"] : ["all", "pending", "bride", "groom"]).includes(d.audience)) {
    throw new BadRequest("Check the template, audience and events, then try again.");
  }
}

function checkSchedule(schedule: Schedule) {
  if (!schedule || !Number.isInteger(schedule.hour) || schedule.hour < 10 || schedule.hour > 19 ||
      !Array.isArray(schedule.enabled) || !schedule.enabled.every(validTemplate) ||
      new Set(schedule.enabled).size !== schedule.enabled.length) {
    throw new BadRequest("Choose a valid schedule between 10 AM and 7 PM.");
  }
}

// Entirely local. No provider calls, guest writes, phone numbers or message bodies in history.
function simulate(data: Brief, draft: Draft, plannedDate?: string): Report {
  const { targets, skipped } = plan(data, draft);
  if (!plannedDate && !targets.length) throw new BadRequest("No eligible recipients. Review the audience.");
  const db = readDB();
  const guests = new Map(db.guests.filter(g => g.weddingId === data.id).map(g => [g.id, g]));
  const events = new Map(db.events.filter(e => e.weddingId === data.id).map(e => [e.id, e]));
  const id = newId("test");
  const attendance: Record<string, number> = {};
  return {
    id, template: draft.template, audience: draft.audience, createdAt: nowISO(), plannedDate, skipped,
    attendance,
    results: targets.map(target => {
      const person = target.person;
      const length = message(data, draft, target).length;
      if (!isCall(draft.template)) return { id: person.id, outcome: "delivered", length };
      const guest = guests.get(person.id)!;
      const call = simulateCall({ ...guest, language: draft.language === "auto" ? guest.language : draft.language },
        target.events.map(e => events.get(e.id)!), data.couple, id);
      for (const [eventId, answer] of Object.entries(call.perEvent)) {
        if (answer === "confirmed") attendance[eventId] = (attendance[eventId] || 0) + call.attending;
      }
      return { id: person.id, outcome: call.outcome, attending: call.attending, length };
    }),
  };
}

type Action =
  | { action: "test"; draft: Draft }
  | { action: "save"; schedule: Schedule }
  | { action: "rehearse"; date: string };

export function updateHub(id: string, action: Action, actor: string) {
  return mutate(db => {
    const hub = getHub(id, db);
    if (action?.action === "save") {
      checkSchedule(action.schedule);
      hub.schedule = { enabled: action.schedule.enabled, hour: action.schedule.hour };
    } else if (action?.action === "test") {
      const data = getBrief(id);
      checkDraft(action.draft, data);
      hub.reports.unshift(simulate(data, action.draft));
    } else if (action?.action === "rehearse") {
      const date = action.date;
      if (typeof date !== "string" || !/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)
        throw new BadRequest("Choose a valid rehearsal date.");
      const data = { ...getBrief(id), today: date };
      const due = dueOn(data, hub.schedule, date);
      if (!due.length) throw new BadRequest("There are no saved rules for that day.");
      hub.reports.unshift(...due.map(m => simulate(data, defaultDraft(data, m.template), date)));
    } else throw new BadRequest("Unknown communication action.");
    hub.reports = hub.reports.slice(0, 25);
    if (!db.communications.includes(hub)) db.communications.push(hub);
    audit(db, { weddingId: id, actor, action: "communication_" + action.action, entity: "communications", entityId: id });
    return hub;
  });
}

// Scheduler uses real IST, independent of a visitor's demo time-travel cookie.
// Markers live outside report retention and commit atomically with simulated outcomes.
export function runScheduledTests(now = new Date()) {
  return transaction(() => runDue(now));
}

function runDue(now: Date) {
  const ist = new Date(now.getTime() + 330 * 60000);
  const date = ist.toISOString().slice(0, 10);
  const hour = ist.getUTCHours();
  if (hour < 10 || hour >= 20) return 0;
  let count = 0;
  for (const hub of readDB().communications) {
    if (hub.schedule.hour > hour || !hub.schedule.enabled.length) continue;
    const data = { ...getBrief(hub.weddingId), today: date };
    for (const { template } of dueOn(data, hub.schedule, date)) {
      if (hub.lastRun[template] === date) continue;
      mutate(() => {
        hub.reports.unshift(simulate(data, defaultDraft(data, template), date));
        hub.reports = hub.reports.slice(0, 25);
        hub.lastRun[template] = date;
      });
      count++;
    }
  }
  return count;
}
