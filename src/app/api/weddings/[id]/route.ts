import { body, handle } from "@/server/http";
import { getWedding, updateWedding } from "@/server/services";
export const GET = handle((_req, p: { id: string }) => getWedding(p.id));
export const PATCH = handle(async (req, p: { id: string }) => updateWedding(p.id, await body(req)));
