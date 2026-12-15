import { body, handle, qs } from "@/server/http";
import { createQuote, listQuotes } from "@/server/services";
export const GET = handle((req) =>
  listQuotes({ weddingId: qs(req).get("weddingId") ?? undefined, vendorId: qs(req).get("vendorId") ?? undefined, leadId: qs(req).get("leadId") ?? undefined }),
);
export const POST = handle(async (req) => createQuote(await body(req)));
