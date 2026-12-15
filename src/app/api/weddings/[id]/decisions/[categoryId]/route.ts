import { body, handle } from "@/server/http";
import { setDecision } from "@/server/services";
import type { Decision } from "@/domain/types";
export const PUT = handle(async (req, p: { id: string; categoryId: string }) =>
  setDecision(p.id, p.categoryId, await body<{ decision: Decision }>(req)),
);
