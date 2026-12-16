import { BadRequest } from "@/server/errors";
import { handle } from "@/server/http";
import { pincodeError } from "@/domain/pincode";
import { resolvePincode } from "@/server/places";
export const GET = handle(async (_req, p: { pin: string }) => {
  const err = pincodeError(p.pin);
  if (err) throw new BadRequest(err);
  return (await resolvePincode(p.pin)) ?? { pincode: p.pin, source: "unknown" };
});
