import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { logListing, removeListing } from "@/server/listings";
import type { ListingStatus } from "@/domain/types";
export const POST = handle(async (req, p: { id: string; listingId: string }) => {
  const b = await body<{ kind: ListingStatus | "note" | "invited"; note?: string; quoteAmount?: number }>(req);
  const viewer = await guard(p.id, b.kind === "booked" ? "vendors.finalize" : "vendors.shortlist");
  return logListing(p.id, p.listingId, b.kind, b, viewer);
});
export const DELETE = handle(async (_req, p: { id: string; listingId: string }) => (await guard(p.id, "vendors.shortlist"), removeListing(p.id, p.listingId)));
