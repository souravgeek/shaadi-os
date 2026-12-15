import { body, handle } from "@/server/http";
import { runCampaign } from "@/server/services";
// Demo mode: runs the simulated AI voice agent synchronously (schedule_call_campaign tool).
export const POST = handle(async (req, p: { id: string }) =>
  runCampaign(p.id, await body<{ eventIds: string[]; guestIds: string[] }>(req)),
);
