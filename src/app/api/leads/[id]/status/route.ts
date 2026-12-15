import { body, handle } from "@/server/http";
import { transitionLead } from "@/server/services";
import type { LeadStatus } from "@/domain/types";
export const POST = handle(async (req, p: { id: string }) => {
  const b = await body<{ to: LeadStatus; by?: string; note?: string }>(req);
  return transitionLead(p.id, b.to, b.by ?? "vendor", b.note);
});
