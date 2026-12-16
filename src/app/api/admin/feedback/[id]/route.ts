import { adminMode } from "@/server/access";
import { triageFeedback } from "@/server/community";
import { Forbidden } from "@/server/errors";
import { body, handle } from "@/server/http";
export const PATCH = handle(async (req, p: { id: string }) => {
  if ((await adminMode()) !== "real" && process.env.SHAADI_DEMO_ADMIN !== "triage") throw new Forbidden("Feedback triage needs the real admin key (ADMIN_KEY).");
  return triageFeedback(p.id, await body(req));
});
