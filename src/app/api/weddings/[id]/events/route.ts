import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { addEvent, replaceEvents } from "@/server/services";
export const PUT = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "settings");
  return replaceEvents(p.id, (await body<{ events: [] }>(req)).events, viewer);
});
export const POST = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "events.toggle");
  return addEvent(p.id, await body(req), viewer);
});
