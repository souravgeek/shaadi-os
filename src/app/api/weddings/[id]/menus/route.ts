import { guard } from "@/server/access";
import { allows } from "@/domain/permissions";
import { body, handle } from "@/server/http";
import { createMenu, menuState } from "@/server/planning";
export const GET = handle(async (_req, p: { id: string }) => {
  const viewer = await guard(p.id);
  const s = menuState(p.id);
  if (allows(viewer, "budget.view")) return s;
  const { wedding: _w, cateringPlanned: _c, total: _t, ...rest } = s;
  return { ...rest, menus: s.menus.map(({ cost: _x, ...m }) => m) };
});
export const POST = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "menu.edit");
  const b = await body<{ eventId: string; templateId?: string }>(req);
  return createMenu(p.id, b.eventId, b.templateId, viewer);
});
