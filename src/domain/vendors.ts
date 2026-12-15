import type { Quote, Vendor } from "./types";

/**
 * All-in style cost estimate for a vendor given a guest count (brief §9.1: hidden costs).
 * Per-plate / per-piece / per-room prices are scaled to the event size.
 */
export function estimateCost(v: Pick<Vendor, "priceMin" | "priceMax" | "priceUnit">, guests: number) {
  const scale = (p: number) => {
    switch (v.priceUnit) {
      case "per_plate":
        return p * guests;
      case "per_piece":
        return p * Math.ceil(guests / 3); // one per household
      case "per_room_night":
        return p * Math.ceil((guests * 0.3) / 2) * 2; // ~30% outstation, 2 per room, 2 nights
      default:
        return p;
    }
  };
  const gst = 0.18;
  return {
    min: Math.round(scale(v.priceMin) * (1 + gst)),
    max: Math.round(scale(v.priceMax) * (1 + gst)),
    note: v.priceUnit === "per_plate" ? `${guests} plates incl. 18% GST` : "incl. 18% GST",
  };
}

export const PRICE_UNIT_LABEL: Record<string, string> = {
  per_plate: "/plate",
  per_event: "/event",
  package: "/package",
  per_piece: "/piece",
  per_room_night: "/room-night",
  per_day: "/day",
  appointment: " (by appointment)",
};

export function quoteTotals(q: Pick<Quote, "items" | "gstPct">) {
  const subtotal = q.items.reduce((s, i) => s + Math.round(i.qty * i.unitPrice), 0);
  const gst = Math.round((subtotal * q.gstPct) / 100);
  return { subtotal, gst, total: subtotal + gst };
}

/** Default quote lines a vendor might send for a lead (demo simulator + quote builder prefill). */
export function defaultQuoteLines(v: Vendor, guests: number) {
  const mid = Math.round((v.priceMin + v.priceMax) / 2 / 100) * 100;
  switch (v.priceUnit) {
    case "per_plate":
      return [
        { label: "Dinner buffet (per plate)", qty: guests, unitPrice: mid },
        { label: "Live counters", qty: 3, unitPrice: 15_000 },
        { label: "Service staff and crockery", qty: 1, unitPrice: Math.round(guests * 80) },
      ];
    case "per_piece":
      return [{ label: "Pieces", qty: Math.ceil(guests / 3), unitPrice: mid }];
    case "per_room_night":
      return [{ label: "Room nights (block rate)", qty: Math.ceil((guests * 0.3) / 2) * 2, unitPrice: mid }];
    default:
      return [
        { label: `${v.name}: ${v.packages[1]?.name ?? "standard"} package`, qty: 1, unitPrice: v.packages[1]?.price ?? mid },
        { label: "Travel and logistics", qty: 1, unitPrice: Math.round(mid * 0.05) },
      ];
  }
}
