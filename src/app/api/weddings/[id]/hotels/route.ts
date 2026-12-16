import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { addHotel } from "@/server/planning";
export const POST = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "stay.manage");
  return addHotel(p.id, await body(req), viewer);
});
