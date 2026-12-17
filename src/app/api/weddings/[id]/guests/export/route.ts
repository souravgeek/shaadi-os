import { guard } from "@/server/access";
import { handle } from "@/server/http";
import { listGuests } from "@/server/services";

function cell(value: string | number | undefined) {
  const text = String(value ?? "");
  const safe = /^\s*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export const GET = handle(async (_req, { id }: { id: string }) => {
  const viewer = await guard(id, "guests.export");
  const { guests } = listGuests(id, viewer);
  const rows = guests.map(g => [g.name, g.phone, g.side, g.group, g.city, g.plusOnes].map(cell).join(","));
  return new Response(["Name,Phone,Side,Household,City,Plus ones", ...rows].join("\r\n"), {
    headers: { "Cache-Control": "private, no-store", "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="wedding-guests.csv"' },
  });
});
