import { guard } from "@/server/access";
import { can } from "@/domain/permissions";
import { Forbidden } from "@/server/errors";
import { body, handle } from "@/server/http";
import { toggleInvite } from "@/server/services";
export const PUT = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id);
  if (viewer.readOnly || !(can(viewer.role, "guests.edit_side") || can(viewer.role, "guests.edit_own"))) throw new Forbidden("Your role can't change invitations.");
  return toggleInvite(p.id, await body<{ guestId?: string; group?: string; eventId: string; invited: boolean }>(req));
});
