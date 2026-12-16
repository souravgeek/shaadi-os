import { guard } from "@/server/access";
import { BadRequest } from "@/server/errors";
import { body, handle, qs } from "@/server/http";
import { createPaymentRequest, listBookings, listPaymentRequests } from "@/server/services";
export const GET = handle(async (req) => {
  const weddingId = qs(req).get("weddingId") ?? undefined;
  if (weddingId) await guard(weddingId, "budget.view");
  return listPaymentRequests({ weddingId, vendorId: qs(req).get("vendorId") ?? undefined }).filter((p) => weddingId || p.weddingId.startsWith("wed_demo"));
});
export const POST = handle(async (req) => {
  const b = await body<{ bookingId: string; milestoneIndex: number }>(req);
  const booking = listBookings({}).find((x) => x.id === b.bookingId);
  if (!booking?.weddingId.startsWith("wed_demo")) throw new BadRequest("Booking not found");
  return createPaymentRequest(b);
});
