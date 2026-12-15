import { body, handle } from "@/server/http";
import { toggleInvite } from "@/server/services";
export const PUT = handle(async (req, p: { id: string }) =>
  toggleInvite(p.id, await body<{ guestId?: string; group?: string; eventId: string; invited: boolean }>(req)),
);
