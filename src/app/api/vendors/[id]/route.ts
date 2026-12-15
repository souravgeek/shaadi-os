import { handle } from "@/server/http";
import { getVendor } from "@/server/services";
export const GET = handle((_req, p: { id: string }) => getVendor(p.id));
