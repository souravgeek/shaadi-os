import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { addOwnVendor, shortlistPlace } from "@/server/listings";
import type { PlaceResult } from "@/server/places";
export const POST = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "vendors.shortlist");
  const b = await body<{ categoryId: string; place?: PlaceResult; own?: { name: string; phone?: string; address?: string; notes?: string } }>(req);
  return b.own ? addOwnVendor(p.id, { categoryId: b.categoryId, ...b.own }, viewer) : shortlistPlace(p.id, b.categoryId, b.place!, viewer);
});
