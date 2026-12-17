import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { confirmAction, type ProposedAction } from "@/server/assistant";
// Executes an AI-proposed action only after the user pressed Confirm (guardrail: preview first).
export const POST = handle(async (req, p: { id: string }) => {
  const { action } = await body<{ action: ProposedAction }>(req);
  const viewer = await guard(p.id, action.tool === "create_lead" ? "vendors.share" : "tasks.own");
  return confirmAction(p.id, action, viewer);
});
