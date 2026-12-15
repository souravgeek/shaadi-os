import { body, handle } from "@/server/http";
import { simulateVendors } from "@/server/services";
export const POST = handle(async (req) => simulateVendors((await body<{ weddingId?: string }>(req)).weddingId));
