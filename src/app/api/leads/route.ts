import { body, handle, qs } from "@/server/http";
import { createLead, listLeads } from "@/server/services";
export const GET = handle((req) => listLeads({ weddingId: qs(req).get("weddingId") ?? undefined, vendorId: qs(req).get("vendorId") ?? undefined }));
export const POST = handle(async (req) => createLead(await body(req)));
