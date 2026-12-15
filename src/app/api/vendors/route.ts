import { handle, qs } from "@/server/http";
import { searchVendors, type VendorQuery } from "@/server/services";
// Also the search_vendors tool. Never invents availability or price: everything comes from the store.
export const GET = handle((req) => {
  const s = qs(req);
  const num = (k: string) => (s.get(k) ? Number(s.get(k)) : undefined);
  const q: VendorQuery = {
    category: s.get("category") ?? undefined,
    city: s.get("city") ?? undefined,
    q: s.get("q") ?? undefined,
    minPrice: num("minPrice"),
    maxPrice: num("maxPrice"),
    minRating: num("minRating"),
    date: s.get("date") ?? undefined,
    guests: num("guests"),
    style: s.get("style") ?? undefined,
    tradition: s.get("tradition") ?? undefined,
    food: s.get("food") ?? undefined,
    verifiedOnly: s.get("verifiedOnly") === "1",
    sort: (s.get("sort") as VendorQuery["sort"]) ?? "relevance",
    budget: num("budget"),
  };
  return searchVendors(q);
});
