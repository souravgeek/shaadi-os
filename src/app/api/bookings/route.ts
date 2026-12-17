import { guard } from "@/server/access";
import { handle, qs } from "@/server/http";
import { listBookings } from "@/server/services";
export const GET = handle(async (req) => {
  const weddingId = qs(req).get("weddingId") ?? undefined;
  if (weddingId) {
    await guard(weddingId, "budget.view");
    await guard(weddingId, "vendors.view");
  }
  return listBookings({ weddingId, vendorId: qs(req).get("vendorId") ?? undefined }).filter((b) => weddingId || b.weddingId.startsWith("wed_demo"));
});
