import { adminMode } from "@/server/access";
import { Forbidden } from "@/server/errors";
import { body, handle } from "@/server/http";
import { verifyVendor } from "@/server/services";
export const POST = handle(async (req, p: { id: string }) => {
  if (!(await adminMode())) throw new Forbidden("Admins only");
  const b = await body<{ verified: boolean; reason?: string }>(req);
  return verifyVendor(p.id, b.verified, b.reason);
});
