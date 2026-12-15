import { body, handle } from "@/server/http";
import { verifyVendor } from "@/server/services";
export const POST = handle(async (req, p: { id: string }) => verifyVendor(p.id, (await body<{ verified: boolean }>(req)).verified));
