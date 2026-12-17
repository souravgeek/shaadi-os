import { guard } from "@/server/access";
import { BadRequest } from "@/server/errors";
import { body, handle, qs } from "@/server/http";
import { createQuote, listLeads, listQuotes } from "@/server/services";
export const GET = handle(async (req) => {
  const weddingId = qs(req).get("weddingId") ?? undefined;
  if (weddingId) {
    await guard(weddingId, "budget.view");
    await guard(weddingId, "vendors.view");
  }
  return listQuotes({ weddingId, vendorId: qs(req).get("vendorId") ?? undefined, leadId: qs(req).get("leadId") ?? undefined }).filter((q) => weddingId || q.weddingId.startsWith("wed_demo"));
});
// Vendor portal: sample vendors quote on demo weddings only.
export const POST = handle(async (req) => {
  const b = await body<Parameters<typeof createQuote>[0]>(req);
  const lead = listLeads({}).find((l) => l.id === b.leadId);
  if (!lead?.weddingId.startsWith("wed_demo")) throw new BadRequest("Lead not found");
  return createQuote({ ...b, by: "vendor" });
});
