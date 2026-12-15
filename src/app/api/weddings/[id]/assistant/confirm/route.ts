import { body, handle } from "@/server/http";
import { confirmAction, type ProposedAction } from "@/server/assistant";
// Executes an AI-proposed action only after the user pressed Confirm (brief §8 guardrails).
export const POST = handle(async (req, p: { id: string }) => confirmAction(p.id, (await body<{ action: ProposedAction }>(req)).action));
