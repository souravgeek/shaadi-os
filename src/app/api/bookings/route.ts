import { handle, qs } from "@/server/http";
import { listBookings } from "@/server/services";
export const GET = handle((req) => listBookings({ weddingId: qs(req).get("weddingId") ?? undefined, vendorId: qs(req).get("vendorId") ?? undefined }));
