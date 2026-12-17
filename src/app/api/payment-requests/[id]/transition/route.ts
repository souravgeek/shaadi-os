import { adminMode, guard } from "@/server/access";
import { allows } from "@/domain/permissions";
import { BadRequest, Forbidden } from "@/server/errors";
import { body, handle } from "@/server/http";
import { listPaymentRequests, paymentAction, viewerActor } from "@/server/services";
import type { Actor, PaymentAction } from "@/domain/types";
export const POST = handle(async (req, p: { id: string }) => {
  const b = await body<{ action: PaymentAction; method?: "upi" | "card" | "netbanking" | "emi"; outcome?: "succeed" | "fail" }>(req);
  const pr = listPaymentRequests({}).find((x) => x.id === p.id);
  if (!pr) throw new BadRequest("Payment request not found");
  const portal = req.headers.get("x-portal");
  let actor: Actor;
  if (portal === "vendor") {
    if (!pr.weddingId.startsWith("wed_demo")) throw new Forbidden("Vendors act on their own bookings only");
    actor = { role: "vendor", name: pr.vendorName };
  } else if (portal === "admin") {
    const mode = await adminMode();
    if (!mode || (mode === "demo" && !pr.weddingId.startsWith("wed_demo"))) throw new Forbidden("Admins only");
    actor = { role: "admin", name: mode === "real" ? "Support" : "Support (demo)" };
  } else {
    const viewer = await guard(pr.weddingId);
    const cap = b.action === "approve" || b.action === "reject" ? "payments.approve" : "payments.pay";
    if (viewer.readOnly || !allows(viewer, cap)) throw new Forbidden("Your role can't act on payments. Ask the couple or the primary contact.");
    actor = viewerActor(viewer);
  }
  return paymentAction(p.id, b.action, actor, b.method, b.outcome ?? "succeed");
});
