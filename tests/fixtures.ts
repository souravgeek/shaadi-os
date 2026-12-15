import type { Booking, FinalizedVendorRecord, Guest, PaymentRequest, Vendor, WeddingEvent } from "@/domain/types";

let n = 0;
export const id = (p = "x") => `${p}_${++n}`;

export function event(partial: Partial<WeddingEvent> = {}): WeddingEvent {
  return {
    id: id("ev"),
    weddingId: "w1",
    name: "Event",
    enabled: true,
    guestsBride: 50,
    guestsGroom: 50,
    venueType: "banquet",
    setting: "either",
    timeOfDay: "night",
    food: ["veg"],
    vendorCategories: [],
    ...partial,
  };
}

export function booking(partial: Partial<Booking> = {}): Booking {
  return {
    id: id("bk"),
    weddingId: "w1",
    vendorId: "v1",
    categoryId: "venue",
    quoteId: "q1",
    contractAmount: 100000,
    milestones: [],
    status: "confirmed",
    paidBySide: "both",
    createdAt: "2026-12-01T00:00:00Z",
    ...partial,
  };
}

export function decision(partial: Partial<FinalizedVendorRecord> = {}): FinalizedVendorRecord {
  return { weddingId: "w1", categoryId: "venue", decision: "yes", updatedAt: "2026-12-01T00:00:00Z", ...partial };
}

export function paymentRequest(partial: Partial<PaymentRequest> = {}): PaymentRequest {
  return {
    id: id("pr"),
    weddingId: "w1",
    bookingId: "bk",
    vendorId: "v1",
    milestoneLabel: "Advance",
    amount: 50000,
    status: "requested",
    history: [],
    createdAt: "2026-12-01T00:00:00Z",
    ...partial,
  };
}

export function guest(partial: Partial<Guest> = {}): Guest {
  return {
    id: id("g"),
    weddingId: "w1",
    name: "Guest",
    side: "bride",
    needsStay: false,
    needsTravel: false,
    vip: false,
    plusOnes: 0,
    language: "en",
    doNotCall: false,
    ...partial,
  };
}

export function vendor(partial: Partial<Vendor> = {}): Vendor {
  return {
    id: id("v"),
    categoryId: "venue",
    name: "Vendor",
    city: "delhi",
    serviceCities: ["delhi"],
    verified: true,
    rating: 4.5,
    reviewCount: 10,
    priceMin: 100000,
    priceMax: 200000,
    priceUnit: "per_event",
    styles: [],
    tags: [],
    featured: false,
    responseHours: 4,
    blockedDates: [],
    packages: [],
    attrs: {},
    phone: "+919800000000",
    about: "",
    ...partial,
  };
}
