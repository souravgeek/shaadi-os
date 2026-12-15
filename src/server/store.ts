import fs from "node:fs";
import os from "node:os";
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
/**
 * Where the JSON store lives. Serverless hosts (Netlify, Vercel, AWS Lambda) have a read-only
 * project folder, so there we use the OS temp folder. That data is per function instance and
 * is wiped on cold start: fine for a demo, not for real users (replace with Postgres, see A5).
 */
const SERVERLESS = !!(process.env.NETLIFY || process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT);
const DATA_DIR = process.env.SHAADI_DATA_DIR || (SERVERLESS ? path.join(os.tmpdir(), "shaadi-os") : path.join(process.cwd(), ".data"));
const DB_FILE = path.join(DATA_DIR, "db.json");

/** Last-resort in-memory copy, used only if no folder is writable at all. */
let memoryDB: DB | null = null;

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
  if (memoryDB) return structuredClone(memoryDB);
  if (!fs.existsSync(DB_FILE)) writeDB(buildSeedDB(emptyDB()));
  if (memoryDB) return structuredClone(memoryDB);
  const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8")) as DB;
  return { ...emptyDB(), ...db };
}

export function writeDB(db: DB) {
  if (memoryDB) {
    memoryDB = structuredClone(db);
    return;
  }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DB_FILE);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (!["EROFS", "EACCES", "EPERM", "ENOENT"].includes(code ?? "")) throw e;
    console.warn(`Store: ${DATA_DIR} is not writable (${code}); keeping demo data in memory`);
    memoryDB = structuredClone(db);
  }
}

/** Read-modify-write helper. The mutator may return a value to the caller. */
export function mutate<T>(fn: (db: DB) => T): T {
  const db = readDB();
  const result = fn(db);
  writeDB(db);
  return result;
}

export function resetDB() {
  memoryDB = null;
  if (fs.existsSync(DB_FILE)) fs.unlinkSync(DB_FILE);
  readDB();
}

export function audit(db: DB, entry: Omit<AuditEntry, "id" | "at">) {
  db.audit.push({ id: newId("au"), at: nowISO(), ...entry });
}
