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
  /** Default start and end time per event key. */
  times?: Record<string, [string, string]>;
  /** Run-of-show blocks per event key: [title, start, minutes, vendor category]. */
  blocks?: Record<string, [string, string, number, string | null][]>;
  /** Events default to no bar and bar options stay hidden. */
  alcoholFree?: boolean;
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
  priceUnit: string;
  appointmentOnly?: boolean;
  /** Counts towards progress (Part D §28.3.5). */
  required?: boolean;
  singular: string;
  plural: string;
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
  /** Shared sample wedding: anyone can open it, it is reset weekly and never mixed with real data. */
  isDemo?: boolean;
  /** Pincode of the main venue area (Part C §25.1) and what it resolved to. */
  pincode?: string;
  area?: string;
  state?: string;
  /** Who pays, in percent (Part D §28.1 step 4). Sums to 100. */
  payerSplit?: { bride: number; groom: number; couple: number };
  /** Payments above this need a second approver (Part A §5.7). */
  twoPersonThreshold?: number;
  /** SHA-256 of the owner's device key. Real weddings are private to whoever holds it. */
  ownerKeyHash?: string;
  /** Wedding is inside the usual lead times: tasks were compressed (Part D §28.3). */
  compressed?: boolean;
  /** Interfaith review: each family acknowledged the differences (Part A §8.3). */
  interfaithAck?: { bride?: boolean; groom?: boolean };
  emergency?: { label: string; phone: string }[];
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
  startTime?: string; // HH:MM
  endTime?: string; // HH:MM, may be past midnight (e.g. 01:00)
  pincode?: string;
  radiusKm?: number;
  venueName?: string;
  dressCode?: string;
  alcohol?: boolean;
  hostSide?: Side;
  notes?: string;
  /** Run-of-show blocks for Day-of mode (Part A §5.1, §5.11). */
  blocks?: RunBlock[];
}

export interface RunBlock {
  id: string;
  title: string;
  start: string; // HH:MM, as planned
  durationMin: number;
  location?: string;
  owner?: string;
  categoryId?: string;
  /** Minutes this block is running late. Later blocks shift by the running total. */
  delayMin?: number;
  done?: boolean;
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
  /** Workspace role (Part D §29). Defaults: owners → owner, primary → primary_contact, else family. */
  role?: MemberRole;
  /** Family quota: how many guests this person may add (Part A §5.3). */
  quota?: number;
  /** SHA-256 of the member's invite key, once their invite link has been created. */
  inviteKeyHash?: string;
  joinedAt?: ISODateTime;
}

export type MemberRole = "owner" | "primary_contact" | "family" | "coordinator";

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
  /** Quote versions per lead; a counter-offer leads to a revised version (Part A §5.6). */
  version?: number;
  note?: string;
  counter?: { amount: number; note?: string; at: ISODateTime; by: string };
  paymentTerms?: string;
  cancellation?: string;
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

export type ActorRole = "owner" | "primary_contact" | "family" | "coordinator" | "vendor" | "admin" | "system";
export interface Actor { role: ActorRole; name: string; contactId?: string }

export interface PaymentRecord {
  method: "upi" | "card" | "netbanking" | "emi";
  gatewayRef: string;
  amount: number;
  paidAt: ISODateTime;
  receiptNo: string;
}

export interface Payout { gross: number; commission: number; fee: number; gst?: number; net: number; releasedAt: ISODateTime }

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
  /** Test-mode money (Part C §24): nothing real moved. */
  simulated?: boolean;
  /** Approvals so far; amounts above the two-person threshold need two different people. */
  approvals?: { by: string; at: ISODateTime; role?: ActorRole }[];
}

/** A payment made outside the platform: cash, UPI, bank transfer (Part C §24 "Keep the tracker"). */
export interface OutsidePayment {
  id: string;
  weddingId: string;
  categoryId?: string;
  vendorName: string;
  amount: number;
  mode: "cash" | "upi" | "bank" | "cheque";
  paidOn: ISODate;
  paidBySide: Side;
  note?: string;
  receiptRef?: string;
  loggedBy: string;
  vendorConfirmed?: boolean;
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
  /** Household-level and logistics fields (Part A §5.3). `group` is the household. */
  tier?: "A" | "B" | "C" | "D" | "E";
  elder?: boolean;
  kids?: number;
  arrival?: ISODate;
  departure?: ISODate;
  travelMode?: "flight" | "train" | "car" | "bus";
  arrivalPoint?: string;
  /** Added through a family member's quota; pending until the couple approves. */
  addedByContactId?: string;
  approval?: "approved" | "pending";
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
  eventId?: string;
  /** Set when the system completed the task (vendor finalized, payment made…). */
  autoCompletedBy?: string;
  priority?: "high" | "normal";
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

// ---------- Menu planner (Part A §5.2) ----------
export interface MenuVersion { version: number; at: ISODateTime; by: string; itemIds: string[]; plates: number; perPlate: number; total: number }
export interface Menu {
  id: string;
  weddingId: string;
  eventId: string;
  templateId?: string;
  itemIds: string[];
  wastagePct: number;
  unconfirmedPct: number; // share of pending RSVPs expected to come
  staffMeals: number;
  bar: "none" | "mocktails" | "bar";
  frozen?: { at: ISODateTime; by: string; version: number };
  versions: MenuVersion[];
  comments: { by: string; at: ISODateTime; text: string }[];
}

// ---------- Stay and travel (Part A §5.4, §5.5) ----------
export interface HotelBlock {
  id: string;
  weddingId: string;
  name: string;
  roomType: string;
  rooms: number;
  ratePerNight: number;
  checkIn: ISODate;
  checkOut: ISODate;
  releaseDate?: ISODate;
  payer: Side | "self";
  distanceKm?: number;
  /** What we last sent the hotel, to show "changed since last sent". */
  lastSent?: { at: ISODateTime; rows: string[] };
}
export interface RoomAllocation { id: string; weddingId: string; hotelId: string; household: string; people: number; from: ISODate; to: ISODate; manual?: boolean }

// ---------- Day-of (Part A §5.11) ----------
export interface CheckIn { weddingId: string; eventId: string; categoryId: string; status: "arrived" | "setup" | "ready"; at: ISODateTime }
export interface Notice { id: string; weddingId: string; eventId?: string; to: string; text: string; at: ISODateTime }

// ---------- Listings from public map data (Part C §25) ----------
export type ListingStatus = "shortlisted" | "called" | "messaged" | "visited" | "quote_received" | "booked" | "rejected";
export interface ListingRecord {
  id: string;
  weddingId: string;
  source: "osm" | "google" | "manual" | "partner";
  sourceId: string;
  categoryId: string;
  /** Stored for OpenStreetMap (ODbL) and manual entries only; Google content is fetched fresh. */
  name?: string;
  address?: string;
  phone?: string;
  website?: string;
  status: ListingStatus;
  quoteAmount?: number;
  invitedAt?: ISODateTime;
  interactions: { at: ISODateTime; kind: ListingStatus | "note" | "invited"; note?: string; by: string }[];
  createdAt: ISODateTime;
}

// ---------- Feedback and analytics (Part B §18, §19) ----------
export interface FeedbackItem {
  id: string;
  type: "idea" | "problem" | "confusing" | "compliment" | "tradition";
  area: string;
  message: string;
  route?: string;
  lang?: string;
  weddingId?: string;
  contact?: string;
  status: "new" | "under_review" | "planned" | "in_progress" | "shipped" | "not_now";
  public: boolean;
  votes: number;
  reply?: string;
  createdAt: ISODateTime;
}
export interface AnalyticsEvent { id: string; name: string; at: ISODateTime; weddingId?: string; demo: boolean; props: Record<string, string | number | boolean | undefined> }

// ---------- Accounts (Part B §17) ----------
export interface Membership { weddingId: string; kind: "owner" | "member"; contactId?: string; addedAt: ISODateTime }
export interface User {
  id: string;
  name?: string;
  phone?: string; // +91XXXXXXXXXX
  email?: string;
  googleSub?: string;
  createdAt: ISODateTime;
  lastSeenAt: ISODateTime;
  consentAt?: ISODateTime;
  productEmails?: boolean;
  roleType?: "couple" | "family" | "planner" | "vendor";
  language?: string;
  /** Bumped by "sign out everywhere"; sessions carry the version they were issued with. */
  sessionVersion: number;
  memberships: Membership[];
}
export interface OtpChallenge { phone: string; codeHash: string; expiresAt: ISODateTime; attempts: number; sentAt: ISODateTime }
