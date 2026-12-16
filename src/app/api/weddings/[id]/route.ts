import { forgetKey, guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { deleteWedding, getWedding, updateWedding } from "@/server/services";
export const GET = handle(async (_req, p: { id: string }) => {
  await guard(p.id);
  const b = getWedding(p.id);
  const { ownerKeyHash: _o, ...wedding } = b.wedding;
  return { ...b, wedding, contacts: b.contacts.map(({ inviteKeyHash: _k, ...c }) => c) };
});
export const PATCH = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "settings");
  return updateWedding(p.id, await body(req), viewer);
});
// "Delete my wedding" (Part B §16.3): removes every row that belongs to it.
export const DELETE = handle(async (_req, p: { id: string }) => {
  await guard(p.id, "settings");
  const out = deleteWedding(p.id);
  await forgetKey(p.id);
  return out;
});
