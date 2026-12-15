import { body, handle } from "@/server/http";
import { updateGuest } from "@/server/services";
export const PATCH = handle(async (req, p: { id: string; guestId: string }) => updateGuest(p.id, p.guestId, await body(req)));
