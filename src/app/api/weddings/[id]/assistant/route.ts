import { guard } from "@/server/access";
import { can } from "@/domain/permissions";
import { body, handle } from "@/server/http";
import { askAssistant, type ChatTurn } from "@/server/assistant";
import { rateLimit } from "@/server/community";
export const POST = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id);
  rateLimit(`ai:${p.id}`, 30, 24 * 3_600_000); // free quota: 30 assistant messages a day per wedding
  const b = await body<{ history: ChatTurn[]; page?: string }>(req);
  return askAssistant(p.id, b.history ?? [], b.page, { hideMoney: !can(viewer.role, "budget.view") });
});
