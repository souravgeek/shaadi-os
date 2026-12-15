// Core entity shapes. Mirrors docs/01-data-model.md. Money is integer INR.

export type ISODate = string; // YYYY-MM-DD
export type ISODateTime = string;
export type Side = "bride" | "groom" | "both";

// ---------- Config shapes ----------
export interface EventTemplate {
  key: string;
  name: string;
  defaultOn: boolean;
  dayOffset: number; // relative to main date
  guestsPct: number; // % of peak guest count
  venueType: string;
  timeOfDay: string;
  foodDefault?: string;
  vendorCategories: string[];
}

export interface RegionalOverride {
  add?: EventTemplate[];
  hide?: string[];
  rename?: Record<string, string>;
}

export interface ChecklistItemTemplate {
  key: string;
  title: string;
  category: string;
  offsetDays: number;
  dependsOn?: string[];
  onlyIfCategory?: string;
}

export interface RitualItem {
  eventKey: string;
  item: string;
  arrangedBy: string;
  buyByOffsetDays: number;
}

export interface WeddingTemplate {
  id: string;
  label: string;
  officiantLabel: string;
  mainEventKey: string;
  events: EventTemplate[];
  regional: Record<string, RegionalOverride>;
  rituals: RitualItem[];
  checklist: ChecklistItemTemplate[];
  tips: string[];
}

export interface TaxonomyCommunity { id: string; label: string; region?: string }
export interface TaxonomyTradition {
  id: string;
  label: string;
  templateId: string;
  communities: TaxonomyCommunity[];
  freeText?: boolean;
}

export interface VendorCategory {
  id: string;
  label: string;
  bucket: string;
  leadTimeDays: number;
  icon: string;
  priceUnit: string;
  appointmentOnly?: boolean;
}

export interface BudgetBucket { id: string; label: string; defaultPct: number }

// ---------- Wedding ----------
export type FundedBy = "couple" | "parents" | "shared";

export interface Wedding {
  id: string;
  coupleNames: { bride: string; groom: string };
  traditionIds: string[]; // e.g. ["hindu"]
  communityIds: string[]; // e.g. ["hindu.punjabi"]
  customTradition?: string;
  brideCity?: string;
  groomCity?: string;
  weddingCity?: string;
  isDestination: boolean;
  suggestDestination?: boolean;
  totalBudget: number;
  flexibilityPct: 0 | 10 | 20;
  budgetSplit: Record<string, number>; // bucket -> pct
  fundedBy: FundedBy;
  approvalLimit: number; // primary-contact approval ceiling
  mainDate?: ISODate;
  datesDecided: boolean;
  preferences: {
    vibe?: string;
    palette?: string;
    mustHaves?: string;
    nonNegotiables?: string;
    sensitivities?: string;
  };
  onboardingStep: number; // 1..9, 10 = done
  createdAt: ISODateTime;
}

export interface WeddingEvent {
  id: string;
  weddingId: string;
  templateKey?: string;
  name: string;
  enabled: boolean;
  city?: string;
  date?: ISODate;
  time?: string;
  guestsBride: number;
  guestsGroom: number;
  venueType: string;
  setting: "indoor" | "outdoor" | "either";
  timeOfDay: string;
  food: string[]; // veg, non_veg, jain, halal
  vendorCategories: string[];
  ritualDifference?: string; // set when blending interfaith templates
}

export interface Contact {
  id: string;
  weddingId: string;
  name: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  side: Side;
  relation: string;
  planningRoles: string[];
  isPrimary: boolean;
  isOwner: boolean;
  language: string;
  contactHours?: string;
}

export interface RoutingRule { categoryId: string; contactId: string }

// ---------- Marketplace ----------
export interface VendorPackage { id: string; name: string; price: number; inclusions: string[] }

export interface Vendor {
  id: string;
  categoryId: string;
  name: string;
  city: string;
  serviceCities: string[];
  verified: boolean;
  rating: number;
  reviewCount: number;
  priceMin: number;
  priceMax: number;
  priceUnit: string;
  capacityMin?: number;
  capacityMax?: number;
  styles: string[];
  tags: string[];
  featured: boolean;
  responseHours: number;
  blockedDates: ISODate[];
  packages: VendorPackage[];
  attrs: Record<string, unknown>;
  phone: string;
  about: string;
}

export const LEAD_STATUSES = [
  "sent",
  "seen",
  "called",
  "quote_shared",
  "site_visit",
  "shortlisted",
  "booked",
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number] | "lost";

export interface StatusChange<S extends string> { from: S | null; to: S; by: string; at: ISODateTime; note?: string }

export interface Lead {
  id: string;
  weddingId: string;
  vendorId: string;
  categoryId: string;
  eventIds: string[];
  date?: ISODate;
  guestCount: number;
  budgetMin: number;
  budgetMax: number;
  notes?: string;
  callbackDate?: ISODate;
  callbackWindow?: string;
  callContactId: string;
  consentId: string;
  status: LeadStatus;
  slaDueAt: ISODateTime;
  createdAt: ISODateTime;
  history: StatusChange<LeadStatus>[];
}

export interface QuoteLine { label: string; qty: number; unitPrice: number }
export interface Quote {
  id: string;
  leadId: string;
  weddingId: string;
  vendorId: string;
  items: QuoteLine[];
  gstPct: number;
  validUntil: ISODate;
  status: "sent" | "accepted" | "declined";
  createdAt: ISODateTime;
}

export interface Milestone { label: string; pct: number; dueDate?: ISODate }
export interface Booking {
  id: string;
  weddingId: string;
  vendorId: string;
  categoryId: string;
  quoteId: string;
  contractAmount: number;
  milestones: Milestone[];
  status: "confirmed" | "cancelled" | "completed";
  paidBySide: Side;
  createdAt: ISODateTime;
}

export type Decision = "yes" | "no" | "looking" | "not_needed";
export interface FinalizedVendorRecord {
  weddingId: string;
  categoryId: string;
  decision: Decision;
  vendorName?: string;
  contact?: string;
  contractAmount?: number;
  advancePaid?: number;
  paymentDates?: ISODate[];
  paidBySide?: Side;
  updatedAt: ISODateTime;
}

// ---------- Payments ----------
export type PaymentStatus =
  | "requested"
  | "approved"
  | "rejected"
  | "cancelled"
  | "paid_held"
  | "released"
  | "disputed"
  | "refunded";

export type PaymentAction =
  | "approve"
  | "reject"
  | "cancel"
  | "pay"
  | "confirm_milestone"
  | "dispute"
  | "refund"
  | "resolve_release"
  | "resolve_refund";

export type ActorRole = "owner" | "primary_contact" | "family" | "vendor" | "admin" | "system";
export interface Actor { role: ActorRole; name: string; contactId?: string }

export interface PaymentRecord {
  method: "upi" | "card" | "netbanking" | "emi";
  gatewayRef: string;
  amount: number;
  paidAt: ISODateTime;
  receiptNo: string;
}

export interface Payout { gross: number; commission: number; fee: number; net: number; releasedAt: ISODateTime }

export interface PaymentRequest {
  id: string;
  weddingId: string;
  bookingId: string;
  vendorId: string;
  milestoneLabel: string;
  amount: number;
  dueDate?: ISODate;
  status: PaymentStatus;
  approvedBy?: string;
  payment?: PaymentRecord;
  payout?: Payout;
  history: StatusChange<PaymentStatus>[];
  createdAt: ISODateTime;
}

// ---------- Guests ----------
export type Rsvp = "pending" | "confirmed" | "declined" | "maybe";
export type CallOutcome =
  | "confirmed"
  | "declined"
  | "maybe"
  | "no_answer"
  | "callback"
  | "wrong_number"
  | "escalated";

export interface Guest {
  id: string;
  weddingId: string;
  name: string;
  phone?: string;
  side: Side;
  relation?: string;
  group?: string;
  city?: string;
  dietary?: string;
  needsStay: boolean;
  needsTravel: boolean;
  vip: boolean;
  plusOnes: number;
  language: string;
  doNotCall: boolean;
  lastCall?: { outcome: CallOutcome; summary: string; transcript: string[]; at: ISODateTime };
}

export interface InviteOverride {
  guestId: string;
  eventId: string;
  invited?: boolean; // default true
  rsvp?: Rsvp;
  attendingCount?: number;
}

// ---------- Tasks / suggestions / audit ----------
export interface Task {
  id: string;
  weddingId: string;
  templateKey?: string;
  title: string;
  category: string;
  dueDate?: ISODate;
  ownerContactId?: string;
  dependsOn: string[];
  status: "todo" | "doing" | "done";
}

export type Severity = "critical" | "warning" | "info" | "opportunity";
export interface Suggestion {
  key: string;
  severity: Severity;
  title: string;
  body: string;
  href?: string;
  actionLabel?: string;
}

export interface SuggestionState { key: string; dismissed?: boolean; snoozedUntil?: ISODateTime }

export interface AuditEntry {
  id: string;
  weddingId?: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  at: ISODateTime;
  detail?: string;
}

export interface ConsentRecord {
  id: string;
  weddingId: string;
  subjectId: string;
  purpose: "lead_share" | "ai_call" | "whatsapp";
  text: string;
  givenAt: ISODateTime;
}
