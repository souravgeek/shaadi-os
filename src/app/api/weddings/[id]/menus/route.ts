import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { createMenu, menuState } from "@/server/planning";
export const GET = handle(async (_req, p: { id: string }) => (await guard(p.id), menuState(p.id)));
export const POST = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "menu.edit");
  const b = await body<{ eventId: string; templateId?: string }>(req);
  return createMenu(p.id, b.eventId, b.templateId, viewer);
});
