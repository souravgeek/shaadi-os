import fs from "node:fs";
import path from "node:path";
import { buildSeedDB } from "./seed/demo";
import { newId, nowISO } from "./ids";
import type {
  AuditEntry,
  Booking,
  ConsentRecord,
  Contact,
  FinalizedVendorRecord,
  Guest,
  InviteOverride,
  Lead,
  PaymentRequest,
  Quote,
  RoutingRule,
  SuggestionState,
  Task,
  Vendor,
  Wedding,
  WeddingEvent,
} from "@/domain/types";

/**
 * Prototype persistence: one JSON file. The shape mirrors the Postgres tables in
 * docs/01-data-model.md, so this module is the only thing to replace (assumption A5).
 */
export interface Campaign {
  id: string;
  weddingId: string;
  eventIds: string[];
  guestIds: string[];
  channel: "ai_call" | "whatsapp" | "sms";
  createdAt: string;
  results: Record<string, number>;
}

export interface DB {
  version: number;
  weddings: Wedding[];
  events: WeddingEvent[];
  contacts: Contact[];
  routing: (RoutingRule & { weddingId: string })[];
  vendors: Vendor[];
  leads: Lead[];
  quotes: Quote[];
  bookings: Booking[];
  decisions: FinalizedVendorRecord[];
  paymentRequests: PaymentRequest[];
  guests: Guest[];
  invites: (InviteOverride & { weddingId: string })[];
  tasks: Task[];
  suggestionStates: (SuggestionState & { weddingId: string })[];
  campaigns: Campaign[];
  consents: ConsentRecord[];
  audit: AuditEntry[];
}

const DB_VERSION = 1;
const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "db.json");

export { newId, nowISO };

export function emptyDB(): DB {
  return {
    version: DB_VERSION,
    weddings: [],
    events: [],
    contacts: [],
    routing: [],
    vendors: [],
    leads: [],
    quotes: [],
    bookings: [],
    decisions: [],
    paymentRequests: [],
    guests: [],
    invites: [],
    tasks: [],
    suggestionStates: [],
    campaigns: [],
    consents: [],
    audit: [],
  };
}

export function readDB(): DB {
  if (!fs.existsSync(DB_FILE)) writeDB(buildSeedDB(emptyDB()));
  const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8")) as DB;
  return { ...emptyDB(), ...db };
}

export function writeDB(db: DB) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}

/** Read-modify-write helper. The mutator may return a value to the caller. */
export function mutate<T>(fn: (db: DB) => T): T {
  const db = readDB();
  const result = fn(db);
  writeDB(db);
  return result;
}

export function resetDB() {
  if (fs.existsSync(DB_FILE)) fs.unlinkSync(DB_FILE);
  readDB();
}

export function audit(db: DB, entry: Omit<AuditEntry, "id" | "at">) {
  db.audit.push({ id: newId("au"), at: nowISO(), ...entry });
}
