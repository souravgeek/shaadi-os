import { guard } from "@/server/access";
import { body, handle, qs } from "@/server/http";
import { createLead, listLeads } from "@/server/services";
export const GET = handle(async (req) => {
  const weddingId = qs(req).get("weddingId") ?? undefined;
  if (weddingId) {
    await guard(weddingId, "budget.view");
    await guard(weddingId, "vendors.view");
  }
  return listLeads({ weddingId, vendorId: qs(req).get("vendorId") ?? undefined }).filter((l) => weddingId || l.weddingId.startsWith("wed_demo"));
});
export const POST = handle(async (req) => {
  const b = await body<Parameters<typeof createLead>[0]>(req);
  const viewer = await guard(b.weddingId, "vendors.share");
  return createLead(b, viewer);
});
