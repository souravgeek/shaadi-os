import { addDays, daysBetween } from "./dates";
import type { CallOutcome, Side } from "./types";
import { fmtDay } from "@/lib/format";

export const templates = {
  progress: "Planning update",
  tasks: "Task reminders",
  payments: "Payment reminders",
  save: "Save the date",
  invite: "Wedding invitation",
  call: "Invitation call",
  followup: "RSVP follow-up",
  travel: "Travel and stay",
  schedule: "Event schedule",
  thanks: "Thank you",
};
export type Template = keyof typeof templates;
export type Audience = "all" | "pending" | "bride" | "groom" | "couple" | "team";
export type Draft = { template: Template; audience: Audience; eventIds: string[]; note: string; language: "auto" | "en" | "hi" };
export const isPlanner = (t: Template) => t === "progress" || t === "tasks" || t === "payments";
export const isCall = (t: Template) => t === "call" || t === "followup";

export type Person = {
  id: string; name: string; side: Side; language: string;
  // A wedding-local group number lets us deduplicate without exposing phone numbers.
  destination: number | null;
  blocked: boolean;
  planner?: { role: string; tasks: string[]; payments: boolean };
  invited?: string[];
  pending?: string[];
  confirmed?: string[];
};
export type Brief = {
  id: string; couple: string; mainDate?: string; today: string;
  progress: number; confirmed: number; payments: string[];
  events: { id: string; name: string; date?: string; time?: string; venue?: string }[];
  planners: Person[]; guests: Person[];
};
export type Report = {
  id: string; createdAt: string; template: Template; audience: Audience; plannedDate?: string;
  skipped: Record<string, number>;
  attendance: Record<string, number>;
  results: { id: string; length: number; outcome: CallOutcome | "delivered"; attending?: number }[];
};
export type Schedule = { enabled: Template[]; hour: number };
export type HubState = { weddingId: string; schedule: Schedule; reports: Report[]; lastRun: Partial<Record<Template, string>> };
export const milestones: { template: Template; offset?: number; description: string }[] = [
  { template: "progress", description: "Planning team · vendor progress and RSVPs" },
  { template: "tasks", description: "Task owners · their open tasks" },
  { template: "payments", description: "Approvers · outstanding payment requests" },
  { template: "save", offset: -60, description: "Invited guests · wedding date" },
  { template: "invite", offset: -30, description: "Invited guests · their events" },
  { template: "call", offset: -21, description: "Invited guests · automated voice invitation" },
  { template: "followup", offset: -14, description: "Only pending or undecided RSVPs" },
  { template: "travel", offset: -7, description: "Invited guests · transport and rooms" },
  { template: "schedule", offset: -1, description: "Invited guests · times and venues" },
  { template: "thanks", offset: 1, description: "Guests who confirmed attendance" },
];

export function defaultDraft(data: Brief, template: Template): Draft {
  return { template, audience: "all", eventIds: data.events.map(e => e.id), note: "", language: "auto" };
}

export function dueOn(data: Brief, schedule: Schedule, date: string) {
  return milestones.filter(m => schedule.enabled.includes(m.template) && (m.offset === undefined
    ? !data.mainDate || date <= data.mainDate
    : !!data.mainDate && addDays(data.mainDate, m.offset) === date));
}

export function plan(data: Brief, draft: Draft) {
  const planner = isPlanner(draft.template);
  const people = planner ? data.planners : data.guests;
  const seen = new Set<number>();
  const skipped: Record<string, number> = {};
  const skip = (why: string) => { skipped[why] = (skipped[why] ?? 0) + 1; };
  const targets: { person: Person; events: Brief["events"] }[] = [];
  for (const p of people) {
    if (draft.audience === "couple" && p.planner?.role !== "owner") continue;
    if (draft.audience === "team" && p.planner?.role === "owner") continue;
    if ((draft.audience === "bride" || draft.audience === "groom") && p.side !== draft.audience) continue;
    if (p.blocked) { skip("Do not call"); continue; }
    if (p.destination === null) { skip("Missing or invalid number"); continue; }
    if (draft.template === "tasks" && !p.planner?.tasks.length) { skip("No open tasks"); continue; }
    if (draft.template === "payments" && (!p.planner?.payments || !data.payments.length)) { skip("No approval needed"); continue; }
    const pending = draft.audience === "pending" || draft.template === "followup";
    const allowed = draft.template === "thanks" ? p.confirmed : pending ? p.pending : p.invited;
    const events = planner ? [] : data.events.filter(e => draft.eventIds.includes(e.id) && allowed?.includes(e.id));
    if (!planner && !events.length) { skip(pending ? "No pending RSVP" : "No matching invitation"); continue; }
    if (seen.has(p.destination)) { skip("Shared number"); continue; }
    seen.add(p.destination);
    targets.push({ person: p, events });
  }
  return { targets, skipped };
}

export function message(data: Brief, draft: Draft, target: ReturnType<typeof plan>["targets"][number]) {
  const { person: p, events } = target;
  const days = data.mainDate && daysBetween(data.today, data.mainDate);
  const countdown = typeof days === "number" && days >= 0 ? (days ? `${days} days to go` : "Today is the wedding!") : "";
  const dates = events.map(e => [e.name, fmtDay(e.date), e.time, e.venue].filter(Boolean).join(" · ")).join("\n");
  const tasks = p.planner?.tasks.slice(0, 3).join("\n");
  const hello = `Namaste ${p.name.split(" ")[0]}!`;
  const wedding = `${data.couple} · ${fmtDay(data.mainDate)}`;
  const hi = draft.language === "hi" || (draft.language === "auto" && p.language === "hi");
  if (isCall(draft.template)) return [
    hi ? `${hello} Main ${data.couple} ki taraf se automated calling assistant hoon. Kya aapke paas do minute hain?`
      : `${hello} I'm an automated assistant calling for ${data.couple}. Is now a good time?`,
    draft.note,
    hi ? "Aapko in functions mein aane ka nimantran hai." : "We'd love to see you at these celebrations.",
    dates,
    hi ? "Kaunse functions mein aap aa paayenge? Kitne log honge? Khaane, safar ya rehne ke liye koi zaroorat hai?"
      : "Which events can you attend? How many will join? Any food, travel or room requests?",
    hi ? "Aap kisi family member se baat kar sakte hain ya aage calls band karwa sakte hain."
      : "You can ask to speak to the family or opt out of future calls.",
  ].filter(Boolean).join("\n\n");
  const body = {
    progress: [countdown, `${data.progress}% of required vendors booked · ${data.confirmed} guests confirmed`, tasks && `Your next tasks\n${tasks}`],
    tasks: [`Your next tasks\n${tasks}`, "Please update the checklist when you're done."],
    payments: ["Please review these open payment requests in the budget.", ...data.payments.slice(0, 3)],
    save: ["Please save the date! We'd love to celebrate with you."],
    invite: ["Please join us for our wedding celebrations.", dates, "Let us know which events you can attend."],
    travel: [dates, "Please share your arrival time and let us know if you need a pickup or a room."],
    schedule: ["Here are your event times and venues.", dates],
    thanks: ["Thank you for being part of our celebration. It meant so much to us!"],
    call: [], followup: [],
  }[draft.template];
  return [hello, wedding, ...body, draft.note].filter(Boolean).join("\n\n");
}
