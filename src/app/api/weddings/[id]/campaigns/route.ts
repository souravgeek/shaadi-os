import { Forbidden } from "@/server/errors";
import { guard, isDemoId } from "@/server/access";
import { body, handle } from "@/server/http";
import { runCampaign } from "@/server/services";
// Calls are always simulated in this beta: no real phone calls are placed.
export const POST = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "guests.campaign");
  if (!isDemoId(p.id)) throw new Forbidden("Use the Communication Hub to test calls without replacing actual RSVPs.");
  return runCampaign(p.id, await body<{ eventIds: string[]; guestIds: string[] }>(req), viewer);
});
