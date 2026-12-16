import taxonomyJson from "@config/taxonomy.json";
import categoriesJson from "@config/vendor-categories.json";
import citiesJson from "@config/cities.json";
import checklistCommonJson from "@config/checklist-common.json";
import hindu from "@config/templates/hindu.json";
import muslim from "@config/templates/muslim.json";
import generic from "@config/templates/generic.json";
import type {
  BudgetBucket,
  ChecklistItemTemplate,
  TaxonomyTradition,
  VendorCategory,
  WeddingTemplate,
} from "./types";

// To add a tradition template: drop a JSON file in config/templates and register it here.
export const TEMPLATES: Record<string, WeddingTemplate> = {
  hindu: hindu as unknown as WeddingTemplate,
  muslim: muslim as unknown as WeddingTemplate,
  generic: generic as unknown as WeddingTemplate,
};

export const TRADITIONS = taxonomyJson.traditions as TaxonomyTradition[];
export const VENDOR_CATEGORIES = categoriesJson.categories as VendorCategory[];
export const BUDGET_BUCKETS = categoriesJson.buckets as BudgetBucket[];
export const MARKETPLACE = categoriesJson.marketplace;
export const COMMON_CHECKLIST = checklistCommonJson.items as ChecklistItemTemplate[];

export interface City {
  id: string;
  label: string;
  state: string;
  region?: string;
  destination?: boolean;
  seedVendors?: boolean;
  priceIndex: number;
}
export const CITIES = citiesJson.cities as City[];
export const DATE_SIGNALS = citiesJson.dateSignals as {
  monthDemand: Record<string, number>;
  priceMultiplierByDemand: Record<string, number>;
  avoidWindows: { label: string; from: string; to: string; appliesTo: string[]; severity?: string }[];
};

export const categoryById = (id: string) => VENDOR_CATEGORIES.find((c) => c.id === id);
export const cityById = (id?: string) => CITIES.find((c) => c.id === id);
export const cityLabel = (id?: string) => cityById(id)?.label ?? (id ? id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "—");

export function defaultBudgetSplit(): Record<string, number> {
  return Object.fromEntries(BUDGET_BUCKETS.map((b) => [b.id, b.defaultPct]));
}

export function templateIdFor(traditionId: string): string {
  return TRADITIONS.find((t) => t.id === traditionId)?.templateId ?? "generic";
}
