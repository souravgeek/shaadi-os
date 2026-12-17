import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { deleteGuest, updateGuest } from "@/server/services";
export const PATCH = handle(async (req, p: { id: string; guestId: string }) => {
  const viewer = await guard(p.id, "guests.edit_own");
  return updateGuest(p.id, p.guestId, await body(req), viewer);
});
export const DELETE = handle(async (_req, p: { id: string; guestId: string }) => {
  const viewer = await guard(p.id, "guests.edit_own");
  return deleteGuest(p.id, p.guestId, viewer);
});
