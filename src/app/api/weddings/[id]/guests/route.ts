import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { addGuests, listGuests } from "@/server/services";
import { parseTable, prepareImport } from "@/domain/guestImport";
import { readDB } from "@/server/store";
export const GET = handle(async (_req, p: { id: string }) => listGuests(p.id, await guard(p.id)));
// Add guests one by one, or import a CSV / pasted sheet. With preview: true nothing is saved and
// duplicates are flagged so the family can decide.
export const POST = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id);
  const b = await body<{ guests?: []; csv?: string; preview?: boolean; skipDuplicates?: boolean }>(req);
  if (b.csv !== undefined) {
    const rows = prepareImport(parseTable(b.csv), readDB().guests.filter((g) => g.weddingId === p.id));
    if (b.preview) return { rows };
    const keep = rows.filter((r) => !r.reason && (!b.skipDuplicates || !r.duplicateOf)).map((r) => r.guest);
    return addGuests(p.id, keep, viewer);
  }
  return addGuests(p.id, b.guests ?? [], viewer);
});
