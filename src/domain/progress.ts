import { VENDOR_CATEGORIES } from "./config";
import type { Booking, FinalizedVendorRecord, WeddingEvent } from "./types";

const REQUIRED = new Set(VENDOR_CATEGORIES.filter((c) => c.required).map((c) => c.id));
export const isRequiredCategory = (id: string) => REQUIRED.has(id);

/**
 * Categories the wedding needs = union of vendor categories of enabled events, minus anything
 * the couple marked "not needed". Disabled events contribute nothing, everywhere.
 */
export function applicableCategories(events: WeddingEvent[], decisions: FinalizedVendorRecord[]): string[] {
  const notNeeded = new Set(decisions.filter((d) => d.decision === "not_needed").map((d) => d.categoryId));
  const set = new Set<string>();
  for (const e of events) if (e.enabled) for (const c of e.vendorCategories) if (!notNeeded.has(c)) set.add(c);
  return [...set];
}

export function finalizedCategories(bookings: Booking[], decisions: FinalizedVendorRecord[]): Set<string> {
  const s = new Set<string>();
  for (const b of bookings) if (b.status !== "cancelled") s.add(b.categoryId);
  for (const d of decisions) if (d.decision === "yes") s.add(d.categoryId);
  return s;
}

export interface Progress {
  /** Required categories this wedding needs: the denominator. */
  applicable: string[];
  finalized: string[];
  pending: string[];
  /** Nice-to-have categories, tracked but not counted in the percentage. */
  optional: string[];
  optionalFinalized: string[];
  pct: number;
}

/** Progress = finalized required vendors ÷ required vendors (Part A §1.2, Part D §28.3.5). */
export function computeProgress(events: WeddingEvent[], bookings: Booking[], decisions: FinalizedVendorRecord[]): Progress {
  const all = applicableCategories(events, decisions);
  const done = finalizedCategories(bookings, decisions);
  const applicable = all.filter((c) => REQUIRED.has(c));
  const optional = all.filter((c) => !REQUIRED.has(c));
  const finalized = applicable.filter((c) => done.has(c));
  const pending = applicable.filter((c) => !done.has(c));
  const pct = applicable.length ? Math.round((finalized.length / applicable.length) * 100) : 0;
  return { applicable, finalized, pending, optional, optionalFinalized: optional.filter((c) => done.has(c)), pct };
}

/**
 * Per-event readiness: share of that event's required vendors that are locked.
 * Returns null when the event needs no vendors, so the UI says "Nothing to book" instead of 100%.
 */
export function eventProgress(event: WeddingEvent, finalized: Set<string>, notNeeded: Set<string>): number | null {
  const cats = event.vendorCategories.filter((c) => REQUIRED.has(c) && !notNeeded.has(c));
  if (!cats.length) return null;
  return Math.round((cats.filter((c) => finalized.has(c)).length / cats.length) * 100);
}
