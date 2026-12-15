import { body, currentRole, handle } from "@/server/http";
import { actorFor, listPaymentRequests, paymentAction } from "@/server/services";
import type { PaymentAction } from "@/domain/types";
export const POST = handle(async (req, p: { id: string }) => {
  const b = await body<{ action: PaymentAction; method?: "upi" | "card" | "netbanking" | "emi" }>(req);
  const pr = listPaymentRequests({}).find((x) => x.id === p.id);
  const role = await currentRole();
  // The vendor portal acts as the vendor regardless of the couple-side role switch.
  const portal = req.headers.get("x-portal");
  const actorRole = portal === "vendor" || portal === "admin" ? portal : role;
  return paymentAction(p.id, b.action, actorFor(pr?.weddingId ?? "", actorRole), b.method);
});
