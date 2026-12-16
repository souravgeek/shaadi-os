import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { setDecision } from "@/server/services";
import type { Decision } from "@/domain/types";
export const PUT = handle(async (req, p: { id: string; categoryId: string }) => {
  const b = await body<{ decision: Decision }>(req);
  const viewer = await guard(p.id, b.decision === "yes" ? "vendors.finalize" : "vendors.shortlist");
  return setDecision(p.id, p.categoryId, b, viewer);
});
