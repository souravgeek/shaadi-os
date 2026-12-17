import { testAccount } from "@/server/testAccounts";
import { selectedPortal } from "@/server/portal";
import { portalActions } from "@/domain/portals";
import { adminMode, newKey, rememberKey, sha256 } from "@/server/access";
import { rateLimit } from "@/server/community";
import { Forbidden } from "@/server/errors";
import { body, handle } from "@/server/http";
import { createWedding, listWeddings } from "@/server/services";
import { addMembership, currentUser } from "@/server/auth";
export const GET = handle(async () => {
  if ((await adminMode()) !== "real") throw new Forbidden("Admins only");
  return listWeddings().map(({ ownerKeyHash: _o, ...w }) => w);
});
// Creating a wedding makes this device its owner: a random key goes into an http-only cookie
// and only its hash is stored.
export const POST = handle(async (req) => {
  if (await testAccount()) throw new Forbidden("Use a sample wedding in your test portal.");
  const role = await selectedPortal();
  if (role && !portalActions(role).createPlan) throw new Forbidden("Switch to the couple or planner portal to create a wedding.");
  rateLimit(`create:${req.headers.get("x-forwarded-for") ?? "local"}`, 10, 3_600_000);
  const key = newKey();
  const w = createWedding(await body(req), { ownerKeyHash: sha256(key) });
  await rememberKey(w.id, `o.${key}`);
  const user = await currentUser();
  if (user) addMembership(user.id, { weddingId: w.id, kind: "owner" });
  const { ownerKeyHash: _o, ...rest } = w;
  return rest;
});
