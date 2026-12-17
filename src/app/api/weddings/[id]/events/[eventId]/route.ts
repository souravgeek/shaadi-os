import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { updateEvent } from "@/server/services";
import type { WeddingEvent } from "@/domain/types";
export const PATCH = handle(async (req, p: { id: string; eventId: string }) => {
  const b = await body<Partial<WeddingEvent>>(req);
  const schedule = b.enabled !== undefined || b.date !== undefined;
  const viewer = await guard(p.id, schedule ? "events.toggle" : "events.edit");
  if (schedule && Object.keys(b).some(k => k !== "enabled" && k !== "date")) await guard(p.id, "events.edit");
  return updateEvent(p.id, p.eventId, b, viewer);
});
