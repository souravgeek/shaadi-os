import { guard, isDemoId } from "@/server/access";
import { BadRequest } from "@/server/errors";
import { handle } from "@/server/http";
import { simulateRsvpWave } from "@/server/services";
export const POST = handle(async (_req, p: { id: string }) => {
  if (!isDemoId(p.id)) throw new BadRequest("Simulated RSVP waves run in the sample weddings only.");
  await guard(p.id, "guests.campaign");
  return simulateRsvpWave(p.id);
});
