import { body, handle } from "@/server/http";
import { replaceEvents } from "@/server/services";
export const PUT = handle(async (req, p: { id: string }) => replaceEvents(p.id, (await body<{ events: [] }>(req)).events));
