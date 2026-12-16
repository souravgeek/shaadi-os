import { guard } from "@/server/access";
import { BadRequest } from "@/server/errors";
import { body, handle } from "@/server/http";
import { acceptQuote, listQuotes } from "@/server/services";
import type { Side } from "@/domain/types";
export const POST = handle(async (req, p: { id: string }) => {
  const q = listQuotes({}).find((x) => x.id === p.id);
  if (!q) throw new BadRequest("Quote not found");
  const viewer = await guard(q.weddingId, "vendors.accept");
  return acceptQuote(p.id, (await body<{ paidBySide?: Side }>(req)).paidBySide, viewer);
});
