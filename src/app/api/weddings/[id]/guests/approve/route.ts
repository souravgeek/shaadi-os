import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { approveGuests } from "@/server/services";
export const POST = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "guests.edit_all");
  const b = await body<{ guestIds: string[]; approve: boolean }>(req);
  return approveGuests(p.id, b.guestIds ?? [], !!b.approve, viewer);
});
