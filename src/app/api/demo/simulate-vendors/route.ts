import { isDemoId } from "@/server/access";
import { BadRequest } from "@/server/errors";
import { body, handle } from "@/server/http";
import { simulateVendors } from "@/server/services";
export const POST = handle(async (req) => {
  const { weddingId } = await body<{ weddingId?: string }>(req);
  if (!isDemoId(weddingId)) throw new BadRequest("Vendor simulation only runs in the sample weddings.");
  return simulateVendors(weddingId);
});
