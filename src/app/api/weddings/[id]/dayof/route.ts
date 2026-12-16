import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { addBlock, checkIn, delayBlock, setBlockDone, setEmergency } from "@/server/planning";
export const POST = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "dayof.run");
  const b = await body<{ action: "delay" | "done" | "checkin" | "emergency" | "block"; eventId?: string; blockId?: string; minutes?: number; done?: boolean; categoryId?: string; status?: "arrived" | "setup" | "ready"; list?: { label: string; phone: string }[]; block?: { title: string; start: string; durationMin: number; categoryId?: string } }>(req);
  switch (b.action) {
    case "delay": return delayBlock(p.id, b.eventId!, b.blockId!, b.minutes ?? 0, viewer);
    case "done": return setBlockDone(p.id, b.eventId!, b.blockId!, !!b.done);
    case "checkin": return checkIn(p.id, b.eventId!, b.categoryId!, b.status ?? "arrived");
    case "emergency": return setEmergency(p.id, b.list ?? [], viewer);
    case "block": return addBlock(p.id, b.eventId!, b.block!);
  }
});
