import type { Booking, FinalizedVendorRecord, WeddingEvent } from "./types";

/**
 * Applicable categories = union of vendor categories needed by enabled events,
 * minus anything the couple explicitly marked "not needed".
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
  applicable: string[];
  finalized: string[];
  pending: string[];
  pct: number;
}

/** Wedding progress = finalized applicable categories / applicable categories (brief §10). */
export function computeProgress(
  events: WeddingEvent[],
  bookings: Booking[],
  decisions: FinalizedVendorRecord[],
): Progress {
  const applicable = applicableCategories(events, decisions);
  const done = finalizedCategories(bookings, decisions);
  const finalized = applicable.filter((c) => done.has(c));
  const pending = applicable.filter((c) => !done.has(c));
  const pct = applicable.length ? Math.round((finalized.length / applicable.length) * 100) : 0;
  return { applicable, finalized, pending, pct };
}

/** Per-event progress: share of that event's categories that are finalized. */
export function eventProgress(event: WeddingEvent, finalized: Set<string>, notNeeded: Set<string>): number {
  const cats = event.vendorCategories.filter((c) => !notNeeded.has(c));
  if (!cats.length) return 100;
  return Math.round((cats.filter((c) => finalized.has(c)).length / cats.length) * 100);
}
