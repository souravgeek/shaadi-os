import { guard } from "@/server/access";
import { BadRequest } from "@/server/errors";
import { handle, qs } from "@/server/http";
import { searchPlaces } from "@/server/places";
import { validPincode } from "@/domain/pincode";
import { mutate, track } from "@/server/store";
// Live vendor and venue search near a pincode. Server-side only; no key reaches the browser.
export const GET = handle(async (req, p: { id: string }) => {
  await guard(p.id, "vendors.view");
  const s = qs(req);
  const pincode = s.get("pincode") ?? "";
  if (!validPincode(pincode)) throw new BadRequest("Enter a valid six-digit pincode");
  const radius = [5, 10, 25, 50].includes(Number(s.get("radius"))) ? Number(s.get("radius")) : 10;
  const out = await searchPlaces(p.id, s.get("category") ?? "", pincode, radius);
  mutate((db) => track(db, "vendor_searched", { category: s.get("category") ?? "", provider: out.provider, results: out.results.length }, p.id));
  return out;
});
