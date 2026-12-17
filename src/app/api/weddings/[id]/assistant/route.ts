import { guard } from "@/server/access";
import { allows } from "@/domain/permissions";
import { body, handle } from "@/server/http";
import { askAssistant, type ChatTurn } from "@/server/assistant";
import { rateLimit } from "@/server/community";
export const POST = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id);
  rateLimit(`ai:${p.id}`, 30, 24 * 3_600_000); // free quota: 30 assistant messages a day per wedding
  const b = await body<{ history: ChatTurn[]; page?: string }>(req);
  const result = await askAssistant(p.id, b.history ?? [], b.page, { hideMoney: !allows(viewer, "budget.view") || !allows(viewer, "vendors.view") });
  return { ...result, actions: result.actions.filter(a => !viewer.readOnly && allows(viewer, a.tool === "create_lead" ? "vendors.share" : "tasks.own")) };
});
