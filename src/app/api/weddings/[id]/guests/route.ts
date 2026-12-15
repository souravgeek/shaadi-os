import { body, handle } from "@/server/http";
import { addGuests, listGuests } from "@/server/services";
import { parseGuestCsv } from "@/domain/guests";
export const GET = handle((_req, p: { id: string }) => listGuests(p.id));
export const POST = handle(async (req, p: { id: string }) => {
  const b = await body<{ guests?: []; csv?: string }>(req);
  return addGuests(p.id, b.csv ? parseGuestCsv(b.csv) : (b.guests ?? []));
});
