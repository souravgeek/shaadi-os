import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { toggleInvite } from "@/server/services";
export const PUT = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "guests.edit_own");
  return toggleInvite(p.id, await body<{ guestId?: string; group?: string; eventId: string; invited: boolean }>(req), viewer);
});
