import { body, handle, qs } from "@/server/http";
import { createPaymentRequest, listPaymentRequests } from "@/server/services";
export const GET = handle((req) => listPaymentRequests({ weddingId: qs(req).get("weddingId") ?? undefined, vendorId: qs(req).get("vendorId") ?? undefined }));
export const POST = handle(async (req) => createPaymentRequest(await body(req)));
