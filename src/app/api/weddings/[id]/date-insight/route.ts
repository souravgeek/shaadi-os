import { guard } from "@/server/access";
import { handle, qs } from "@/server/http";
import { getWedding, searchVendors } from "@/server/services";
import { dateInsight } from "@/domain/dates";
export const GET = handle(async (req, p: { id: string }) => {
  await guard(p.id);
  const { wedding } = getWedding(p.id);
  const dates = (qs(req).get("dates") ?? "").split(",").filter(Boolean).slice(0, 6);
  const all = wedding.isDemo ? searchVendors({ category: "venue", city: wedding.weddingCity }).total : 0;
  return dates.map((d) => {
    const free = all ? searchVendors({ category: "venue", city: wedding.weddingCity, date: d }).total : 0;
    return dateInsight(d, wedding.traditionIds, all ? free / all : undefined);
  });
});
