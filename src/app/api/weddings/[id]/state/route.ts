import { guard } from "@/server/access";
import { handle } from "@/server/http";
import { weddingState } from "@/server/services";
export const GET = handle(async (_req, p: { id: string }) => {
  await guard(p.id, "budget.view");
  return weddingState(p.id);
});
