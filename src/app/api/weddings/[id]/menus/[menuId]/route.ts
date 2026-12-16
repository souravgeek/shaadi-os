import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { commentMenu, freezeMenu, updateMenu } from "@/server/planning";
export const PATCH = handle(async (req, p: { id: string; menuId: string }) => {
  const viewer = await guard(p.id, "menu.edit");
  return updateMenu(p.id, p.menuId, await body(req), viewer);
});
// action: freeze | unfreeze | comment
export const POST = handle(async (req, p: { id: string; menuId: string }) => {
  const b = await body<{ action: "freeze" | "unfreeze" | "comment"; text?: string }>(req);
  const viewer = await guard(p.id, b.action === "comment" ? "menu.comment" : "menu.freeze");
  return b.action === "comment" ? commentMenu(p.id, p.menuId, b.text ?? "", viewer) : freezeMenu(p.id, p.menuId, b.action === "freeze", viewer);
});
