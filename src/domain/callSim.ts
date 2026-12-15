import { hashString, mulberry32 } from "./rng";
import type { CallOutcome, Guest, WeddingEvent } from "./types";

const GREETING: Record<string, (couple: string) => string> = {
  en: (c) => `Namaste! I'm an automated calling assistant on behalf of ${c}. Is this a good time for a 2-minute invitation call?`,
  hi: (c) => `Namaste! Main ${c} ki taraf se ek automated calling assistant bol rahi hoon. Kya aapke paas 2 minute hain?`,
};

export interface SimulatedCall {
  outcome: CallOutcome;
  perEvent: Record<string, "confirmed" | "declined" | "maybe">;
  attending: number;
  summary: string;
  transcript: string[];
  escalateTo?: string;
}

/**
 * Demo-mode stand-in for the voice agent (brief §6.4, §11). Deterministic per guest + campaign
 * so a re-run gives the same result. Always discloses that it is automated.
 */
export function simulateCall(guest: Guest, events: WeddingEvent[], couple: string, campaignSeed: string): SimulatedCall {
  const r = mulberry32(hashString(guest.id + campaignSeed));
  const roll = r();
  const greet = (GREETING[guest.language] ?? GREETING.en)(couple);
  const t: string[] = [`Assistant: ${greet}`];

  if (roll < 0.1) return { outcome: "no_answer", perEvent: {}, attending: 0, summary: "No answer after 2 attempts; retry scheduled in the next call window.", transcript: ["(no answer)", "(retry: no answer)"] };
  if (roll < 0.13) return { outcome: "wrong_number", perEvent: {}, attending: 0, summary: "Number belongs to someone else. Please update the guest's phone.", transcript: [...t, "Callee: Wrong number, there's nobody by that name here."] };
  if (roll < 0.2) {
    t.push(`${guest.name}: I'm driving right now, can you call me in the evening?`, "Assistant: Of course, I'll call back after 6 PM. Thank you!");
    return { outcome: "callback", perEvent: {}, attending: 0, summary: "Asked for a call back after 6 PM.", transcript: t };
  }
  if (roll < 0.24) {
    t.push(`${guest.name}: Wait, who is this? Why is a machine calling me about a wedding?`, "Assistant: I understand. I'll ask a family member to call you personally. Sorry for the trouble.");
    return { outcome: "escalated", perEvent: {}, attending: 0, summary: "Guest was uncomfortable with an automated call; handed to a family member.", transcript: t, escalateTo: guest.side === "groom" ? "groom side contact" : "bride side contact" };
  }

  t.push(`${guest.name}: Yes, tell me.`);
  const perEvent: SimulatedCall["perEvent"] = {};
  for (const e of events) {
    const x = r();
    const ans = roll > 0.88 ? "declined" : x < 0.75 ? "confirmed" : x < 0.9 ? "maybe" : "declined";
    perEvent[e.id] = ans;
    t.push(`Assistant: ${e.name} is on ${e.date ?? "a date to be announced"}${e.time ? ` at ${e.time}` : ""}. Will you be able to join?`);
    t.push(`${guest.name}: ${ans === "confirmed" ? "Yes, we'll be there." : ans === "maybe" ? "Not sure yet, I'll let you know." : "Sorry, we won't make it to that one."}`);
  }
  const confirmed = Object.values(perEvent).filter((v) => v === "confirmed").length;
  const attending = confirmed ? 1 + (r() < 0.5 ? guest.plusOnes : Math.max(0, guest.plusOnes - 1)) : 0;
  if (confirmed) {
    t.push(`Assistant: How many people will be coming, including you?`, `${guest.name}: ${attending}.`);
    if (guest.needsStay) t.push("Assistant: You mentioned needing a stay; I'll pass that on to the family.");
  }
  t.push("Assistant: Thank you! The family will share venue details on WhatsApp.");
  const outcome: CallOutcome = confirmed ? "confirmed" : Object.values(perEvent).includes("maybe") ? "maybe" : "declined";
  const summary =
    outcome === "confirmed"
      ? `Confirmed for ${confirmed}/${events.length} events, ${attending} attending.`
      : outcome === "maybe"
        ? "Undecided; follow up in a week."
        : "Declined all events, sent wishes.";
  return { outcome, perEvent, attending, summary, transcript: t };
}
