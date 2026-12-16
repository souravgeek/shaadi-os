import { guard } from "@/server/access";
import { handle } from "@/server/http";
import { generateWorkspace } from "@/server/services";
// The workspace generator: idempotent, so pressing "Create my plan" twice creates one plan.
export const POST = handle(async (_req, p: { id: string }) => {
  const viewer = await guard(p.id, "settings");
  return generateWorkspace(p.id, viewer);
});
