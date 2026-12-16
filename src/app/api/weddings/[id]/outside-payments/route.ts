import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { logOutsidePayment } from "@/server/services";
export const POST = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "payments.log");
  return logOutsidePayment(p.id, await body(req), viewer);
});
