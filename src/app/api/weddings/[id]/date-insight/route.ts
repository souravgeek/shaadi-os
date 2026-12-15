import { handle, qs } from "@/server/http";
import { getWedding, searchVendors } from "@/server/services";
import { dateInsight } from "@/domain/dates";
export const GET = handle((req, p: { id: string }) => {
  const { wedding } = getWedding(p.id);
  const dates = (qs(req).get("dates") ?? "").split(",").filter(Boolean);
  const all = searchVendors({ category: "venue", city: wedding.weddingCity }).total;
  return dates.map((d) => {
    const free = searchVendors({ category: "venue", city: wedding.weddingCity, date: d }).total;
    return dateInsight(d, wedding.traditionIds, all ? free / all : undefined);
  });
});
