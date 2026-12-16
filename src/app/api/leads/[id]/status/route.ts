import { BadRequest } from "@/server/errors";
import { body, handle } from "@/server/http";
import { listLeads, transitionLead } from "@/server/services";
import type { LeadStatus } from "@/domain/types";
// Vendor portal (sample vendors only, so only demo weddings).
export const POST = handle(async (req, p: { id: string }) => {
  const b = await body<{ to: LeadStatus; note?: string }>(req);
  const lead = listLeads({}).find((l) => l.id === p.id);
  if (!lead?.weddingId.startsWith("wed_demo")) throw new BadRequest("Lead not found");
  return transitionLead(p.id, b.to, "vendor", b.note);
});
