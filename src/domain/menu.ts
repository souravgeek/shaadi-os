import menus from "@config/menus.json";
import { isInvited, indexInvites } from "./guests";
import { TRADITIONS } from "./config";
import type { Guest, InviteOverride, Menu, WeddingEvent } from "./types";

export interface MenuItem { id: string; name: string; course: string; diet: string[]; costPerHead: number; cuisine: string; spice: number; allergens: string[] }
export const MENU_ITEMS = menus.items as MenuItem[];
export const MENU_TEMPLATES = menus.templates as Record<string, { label: string; items: string[] }>;
export const COURSES = menus.courses as [string, string][];
export const MENU_COSTS = menus.costs;
export const BAR_OPTIONS = menus.bar as Record<Menu["bar"], { label: string; perHead: number }>;
const itemById = new Map(MENU_ITEMS.map((i) => [i.id, i]));
export const menuItem = (id: string) => itemById.get(id);

/** Suggested template for an event: regional default, else the tradition's default for that event. */
export function defaultMenuTemplate(traditionIds: string[], communityIds: string[], eventKey?: string): string | undefined {
  const regional = menus.regionalDefaults as Record<string, string>;
  const byEvent = menus.defaultsByEvent as Record<string, Record<string, string>>;
  const regions = TRADITIONS.flatMap((t) => t.communities.filter((c) => communityIds.includes(c.id)).map((c) => c.region)).filter(Boolean) as string[];
  const templateIds = traditionIds.map((t) => TRADITIONS.find((x) => x.id === t)?.templateId ?? "generic");
  const tradDefault = templateIds.map((t) => (eventKey ? byEvent[t]?.[eventKey] : undefined)).find(Boolean);
  const main = ["vivah", "nikah", "walima", "reception", "sangeet", "mangni", "bou_bhaat"].includes(eventKey ?? "");
  const reg = regions.map((r) => regional[r]).find(Boolean);
  return (main && reg) || tradDefault || (eventKey ? undefined : reg);
}

export interface PlateCount {
  confirmedHeads: number;
  expectedFromPending: number;
  kids: number;
  elderly: number;
  guestPlates: number;
  staffMeals: number;
  byDiet: Record<string, number>;
}

/**
 * Plates are computed, never typed (Part A §5.2): confirmed heads + kids at a reduced ratio +
 * a share of pending RSVPs + vendor and staff meals. Pending family-quota guests are left out.
 */
export function plateCount(event: WeddingEvent, guests: Guest[], invites: InviteOverride[], menu?: Pick<Menu, "unconfirmedPct" | "staffMeals">): PlateCount {
  const idx = indexInvites(invites);
  const ratio = MENU_COSTS.kidsPlateRatio;
  const share = (menu?.unconfirmedPct ?? MENU_COSTS.defaultUnconfirmedPct) / 100;
  const out: PlateCount = { confirmedHeads: 0, expectedFromPending: 0, kids: 0, elderly: 0, guestPlates: 0, staffMeals: menu?.staffMeals ?? 0, byDiet: {} };
  let plates = 0;
  for (const g of guests) {
    if (g.approval === "pending" || !isInvited(idx, g.id, event.id)) continue;
    const o = idx.get(`${g.id}:${event.id}`);
    const rsvp = o?.rsvp ?? "pending";
    if (rsvp === "declined") continue;
    const heads = rsvp === "confirmed" ? (o?.attendingCount ?? 1 + g.plusOnes) : 1 + g.plusOnes;
    const weight = rsvp === "confirmed" ? 1 : share;
    const kids = Math.min(g.kids ?? 0, Math.max(heads - 1, 0));
    const p = ((heads - kids) + kids * ratio) * weight;
    plates += p;
    if (rsvp === "confirmed") out.confirmedHeads += heads;
    else out.expectedFromPending += heads * share;
    out.kids += kids * weight;
    if (g.elder) out.elderly += weight;
    const diet = g.dietary || "veg";
    out.byDiet[diet] = (out.byDiet[diet] ?? 0) + heads * weight;
  }
  out.guestPlates = Math.ceil(plates);
  out.expectedFromPending = Math.round(out.expectedFromPending);
  out.kids = Math.round(out.kids);
  out.elderly = Math.round(out.elderly);
  for (const k of Object.keys(out.byDiet)) out.byDiet[k] = Math.round(out.byDiet[k]);
  return out;
}

export interface MenuCost {
  foodPerPlate: number;
  platesWithWastage: number;
  food: number;
  service: number;
  crockery: number;
  bar: number;
  staff: number;
  gst: number;
  total: number;
  perPlate: number;
}

/** Per-head cost engine: food, service, crockery and wastage buffer, bar, staff meals, GST. */
export function menuCost(menu: Pick<Menu, "itemIds" | "wastagePct" | "bar" | "staffMeals">, plates: Pick<PlateCount, "guestPlates" | "kids">, priceIndex = 1): MenuCost {
  const foodPerPlate = Math.round(menu.itemIds.reduce((s, id) => s + (menuItem(id)?.costPerHead ?? 0), 0) * priceIndex);
  const platesWithWastage = Math.ceil(Math.round(plates.guestPlates * (100 + menu.wastagePct)) / 100);
  const food = foodPerPlate * platesWithWastage;
  const service = Math.round((food * MENU_COSTS.servicePct) / 100);
  const crockery = MENU_COSTS.crockeryPerPlate * platesWithWastage;
  const bar = Math.round(BAR_OPTIONS[menu.bar].perHead * Math.max(plates.guestPlates - plates.kids, 0) * priceIndex);
  const staff = menu.staffMeals * MENU_COSTS.staffMealRate;
  const subtotal = food + service + crockery + bar + staff;
  const gst = Math.round((subtotal * MENU_COSTS.gstPct) / 100);
  const total = subtotal + gst;
  return { foodPerPlate, platesWithWastage, food, service, crockery, bar, staff, gst, total, perPlate: plates.guestPlates ? Math.round(total / plates.guestPlates) : 0 };
}

/** Things the caterer must know or the couple should fix before freezing. */
export function menuWarnings(menu: Pick<Menu, "itemIds" | "bar">, plates: PlateCount, event: Pick<WeddingEvent, "alcohol" | "food">, halalOnly: boolean): string[] {
  const items = menu.itemIds.map(menuItem).filter(Boolean) as MenuItem[];
  const w: string[] = [];
  const has = (tag: string, course?: string[]) => items.some((i) => i.diet.includes(tag) && (!course || course.includes(i.course)));
  const mains = ["mains", "dal", "rice"];
  if ((plates.byDiet.jain ?? 0) > 0 && !has("jain", mains)) w.push(`${plates.byDiet.jain} Jain guests but no Jain main course. Add a Jain dal or sabzi, cooked in a separate kitchen.`);
  if ((plates.byDiet.vegan ?? 0) > 0 && !has("vegan", mains)) w.push(`${plates.byDiet.vegan} vegan guests but no vegan main course.`);
  if (halalOnly) {
    const nonHalal = items.filter((i) => i.diet.includes("non_veg") && !i.diet.includes("halal"));
    if (nonHalal.length) w.push(`Not marked halal: ${nonHalal.map((i) => i.name).join(", ")}. Swap them or ask the caterer for a zabiha certificate.`);
  }
  if (menu.bar !== "none" && event.alcohol === false) w.push("This event is marked alcohol-free, so the bar package is not allowed.");
  if ((plates.byDiet.jain ?? 0) > 0 || halalOnly) w.push("Ask the caterer to acknowledge separate kitchens and serving lines for Jain and halal food.");
  return w;
}
