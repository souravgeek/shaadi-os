import { guard } from "@/server/access";
import { handle } from "@/server/http";
import { confirmOutsidePayment, deleteOutsidePayment } from "@/server/services";
export const PATCH = handle(async (_req, p: { id: string; paymentId: string }) => confirmOutsidePayment(p.id, p.paymentId, await guard(p.id, "payments.log")));
export const DELETE = handle(async (_req, p: { id: string; paymentId: string }) => (await guard(p.id, "payments.log"), deleteOutsidePayment(p.id, p.paymentId)));
