import { guard } from "@/server/access";
import { updateHub } from "@/server/communications";
import { body, handle } from "@/server/http";

export const POST = handle(async (req, { id }: { id: string }) => {
  const viewer = await guard(id, "guests.campaign");
  return updateHub(id, await body<Parameters<typeof updateHub>[1]>(req), viewer.name);
});
