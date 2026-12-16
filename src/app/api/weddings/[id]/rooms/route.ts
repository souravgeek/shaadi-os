import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { autoAllocateRooms, moveHousehold } from "@/server/planning";
// action "auto": smart allocation; action "move": a household to a hotel (or null to unassign).
export const POST = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "stay.manage");
  const b = await body<{ action: "auto" | "move"; household?: string; hotelId?: string | null }>(req);
  return b.action === "auto" ? autoAllocateRooms(p.id, viewer) : moveHousehold(p.id, b.household ?? "", b.hotelId ?? null, viewer);
});
