import { categoryById } from "@/domain/config";
import type { ListingRecord, ListingStatus } from "@/domain/types";
import type { Viewer } from "./access";
import { BadRequest, NotFound } from "./errors";
import type { PlaceResult } from "./places";
import { setDecision } from "./services";
import { audit, mutate, newId, nowISO, readDB, track } from "./store";

/**
 * Shortlists and the interaction log for public listings (Part C §25.6). A couple's details are
 * never released to a business that has not joined; "Invite to Taiyaari" only records the
 * request until a messaging provider is connected and the business claims its listing.
 */
export function listListings(weddingId: string) {
  const db = readDB();
  return db.listings.filter(l => l.weddingId === weddingId).map(l => {
    if (l.source !== "partner") return l;
    const p = db.vendorApplications.find(a => a.id === l.sourceId && a.status === "approved" && a.profile.category === l.categoryId)?.profile;
    return { ...l, name: p?.business ?? l.name, phone: p?.phone, website: p?.portfolio };
  });
}

export function shortlistPartner(weddingId: string, partnerId: string, viewer: Viewer) {
  return mutate(db => {
    const partner = db.vendorApplications.find(a => a.id === partnerId && a.status === "approved");
    const wedding = db.weddings.find(w => w.id === weddingId);
    if (!partner || !wedding || wedding.isDemo) throw new NotFound("This listing is no longer available.");
    const existing = db.listings.find(l => l.weddingId === weddingId && l.source === "partner" && l.sourceId === partnerId && l.categoryId === partner.profile.category);
    if (existing) return existing;
    const at = nowISO();
    const row: ListingRecord = {
      id: newId("ls"), weddingId, categoryId: partner.profile.category, sourceId: partner.id,
      source: "partner", name: partner.profile.business, createdAt: at, status: "shortlisted",
      interactions: [{ at, kind: "shortlisted", by: viewer.name }],
    };
    db.listings.push(row);
    track(db, "listing_shortlisted", { category: row.categoryId, source: row.source }, weddingId);
    return row;
  });
}

export function shortlistPlace(weddingId: string, categoryId: string, place: PlaceResult, viewer?: Viewer) {
  return mutate((db) => {
    if (!categoryById(categoryId)) throw new BadRequest("Unknown category");
    if (!place || typeof place.id !== "string" || place.id.startsWith("partner_") || !["google", "osm"].includes(place.source)) throw new BadRequest("Choose a search result.");
    const existing = db.listings.find((l) => l.weddingId === weddingId && l.sourceId === place.id);
    if (existing) return existing;
    const google = place.source === "google";
    const rec: ListingRecord = {
      id: newId("ls"),
      weddingId,
      source: place.source,
      sourceId: place.id,
      categoryId,
      // Google Maps content may not be stored; we keep the place ID and fetch details fresh.
      name: google ? undefined : place.name,
      address: google ? undefined : place.address,
      phone: google ? undefined : place.phone,
      website: google ? undefined : place.website,
      status: "shortlisted",
      interactions: [{ at: nowISO(), kind: "shortlisted", by: viewer?.name ?? "Couple" }],
      createdAt: nowISO(),
    };
    db.listings.push(rec);
    track(db, "listing_shortlisted", { category: categoryId, source: place.source }, weddingId);
    return rec;
  });
}

export function addOwnVendor(weddingId: string, input: { categoryId: string; name: string; phone?: string; address?: string; notes?: string }, viewer?: Viewer) {
  return mutate((db) => {
    if (!categoryById(input.categoryId)) throw new BadRequest("Unknown category");
    if (!input.name?.trim()) throw new BadRequest("Vendor name?");
    const rec: ListingRecord = { id: newId("ls"), weddingId, source: "manual", sourceId: newId("own"), categoryId: input.categoryId, name: input.name.trim(), phone: input.phone, address: input.address, status: "shortlisted", interactions: [{ at: nowISO(), kind: "shortlisted", by: viewer?.name ?? "Couple", note: input.notes }], createdAt: nowISO() };
    db.listings.push(rec);
    return rec;
  });
}

export function logListing(weddingId: string, id: string, kind: ListingStatus | "note" | "invited", input: { note?: string; quoteAmount?: number; name?: string }, viewer?: Viewer) {
  return mutate((db) => {
    const l = db.listings.find((x) => x.id === id && x.weddingId === weddingId);
    if (!l) throw new NotFound("Listing not found");
    if (kind === "invited") {
      if (l.source === "partner") throw new BadRequest("This business is already listed.");
      if (l.source === "manual") throw new BadRequest("This vendor was added by you; share their number with them directly.");
      l.invitedAt = nowISO();
      l.interactions.push({ at: nowISO(), kind, by: viewer?.name ?? "Couple", note: "Invite recorded. Nothing about you is shared until the business claims its listing." });
      track(db, "listing_invited", { category: l.categoryId }, weddingId);
      return l;
    }
    if (kind === "quote_received") {
      const amt = Math.round(Number(input.quoteAmount));
      if (!(amt > 0)) throw new BadRequest("Enter the quoted amount");
      l.quoteAmount = amt;
    }
    if (kind !== "note") l.status = kind;
    l.interactions.push({ at: nowISO(), kind, by: viewer?.name ?? "Couple", note: input.note?.slice(0, 300) });
    audit(db, { weddingId, actor: viewer ? `${viewer.role}:${viewer.name}` : "owner", action: `listing:${kind}`, entity: "listing", entityId: id });
    // Booking a public listing finalizes the category like an off-platform vendor: progress, budget, tasks.
    if (kind === "booked") setDecision(weddingId, l.categoryId, { decision: "yes", vendorName: l.name ?? input.name ?? "Vendor found on maps", contact: l.phone, contractAmount: l.quoteAmount }, viewer);
    return l;
  });
}

export function removeListing(weddingId: string, id: string) {
  return mutate((db) => {
    db.listings = db.listings.filter((l) => !(l.id === id && l.weddingId === weddingId));
  });
}
