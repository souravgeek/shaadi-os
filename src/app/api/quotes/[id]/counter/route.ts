import { guard } from "@/server/access";
import { BadRequest } from "@/server/errors";
import { body, handle } from "@/server/http";
import { counterOffer, listQuotes } from "@/server/services";
export const POST = handle(async (req, p: { id: string }) => {
  const q = listQuotes({}).find((x) => x.id === p.id);
  if (!q) throw new BadRequest("Quote not found");
  const viewer = await guard(q.weddingId, "vendors.share");
  const b = await body<{ amount: number; note?: string }>(req);
  return counterOffer(p.id, Number(b.amount), b.note, viewer);
});
