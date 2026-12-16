import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { deleteHotel, markRoomingSent, stayState } from "@/server/planning";
export const DELETE = handle(async (_req, p: { id: string; hotelId: string }) => (await guard(p.id, "stay.manage"), deleteHotel(p.id, p.hotelId)));
export const POST = handle(async (req, p: { id: string; hotelId: string }) => {
  await guard(p.id, "stay.manage");
  await body(req);
  return markRoomingSent(p.id, p.hotelId);
});
// Rooming list for the hotel, as CSV.
export const GET = handle(async (_req, p: { id: string; hotelId: string }) => {
  await guard(p.id, "stay.manage");
  const list = stayState(p.id).lists.find((l) => l.hotel.id === p.hotelId);
  const csv = ["Household | Guests | Rooms | Dates | Requests", ...(list?.rows ?? [])].map((r) => r.split(" | ").map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="rooming-list-${p.hotelId}.csv"` } });
});
