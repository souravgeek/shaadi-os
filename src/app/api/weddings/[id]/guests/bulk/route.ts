import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { bulkUpdateGuests } from "@/server/services";
import type { Guest } from "@/domain/types";
export const PATCH = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "guests.edit_own");
  const b = await body<{ guestIds: string[]; patch: Partial<Guest> }>(req);
  return { updated: bulkUpdateGuests(p.id, b.guestIds ?? [], b.patch ?? {}, viewer) };
});
