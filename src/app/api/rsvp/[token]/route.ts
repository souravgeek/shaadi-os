import { BadRequest } from "@/server/errors";
import { body, handle } from "@/server/http";
import { readRsvpToken } from "@/server/links";
import { submitHouseholdRsvp } from "@/server/services";
import { rateLimit } from "@/server/community";
// Personal household RSVP link: no login, signed token, this household only.
export const POST = handle(async (req, p: { token: string }) => {
  const t = readRsvpToken(p.token);
  if (!t) throw new BadRequest("This RSVP link is not valid. Ask the family for a fresh one.");
  rateLimit(`rsvp:${p.token}`, 20, 3_600_000);
  const b = await body<{ answers: { eventId: string; rsvp: "confirmed" | "declined" | "maybe"; attending?: number }[]; extra?: Record<string, string | boolean> }>(req);
  return submitHouseholdRsvp(t.weddingId, t.household, b.answers ?? [], (b.extra ?? {}) as never);
});
