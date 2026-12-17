import { emptyProfile } from "@/domain/vendorApplication";
import { testAccount } from "./testAccounts";
import type { Policy } from "@/domain/permissions";
import type { ApplicationRecord } from "./vendorApplications";
import type { HubState } from "@/domain/communications";
import { cache } from "react";
import { supabaseStore } from "./supabase";
import { AsyncLocalStorage } from "node:async_hooks";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildSeedDB, DEMO_WEDDING_IDS } from "./seed/demo";
import { newId, nowISO } from "./ids";
import type {
  AnalyticsEvent,
  AuditEntry,
  Booking,
  CheckIn,
  ConsentRecord,
  Contact,
  FeedbackItem,
  FinalizedVendorRecord,
  OtpChallenge,
  User,
  Guest,
  HotelBlock,
  InviteOverride,
  Lead,
  ListingRecord,
  Menu,
  Notice,
  OutsidePayment,
  PaymentRequest,
  Quote,
  RoomAllocation,
  RoutingRule,
  SuggestionState,
  Task,
  Vendor,
  Wedding,
  WeddingEvent,
} from "@/domain/types";

/**
 * Persistence. The planning database is one JSON document whose shape mirrors the tables in
 * docs/01-data-model.md. Where it lives depends on the environment:
 *
 *   DATABASE_URL set      → Postgres (for example Supabase), table shaadi_store
 *   Supabase API configured → same table over HTTPS
 *   running on Netlify    → Netlify Blobs (site-wide store, survives deploys and cold starts)
 *   otherwise             → .data/db.json on disk (local development)
 *
 * Writes are optimistic: a write only succeeds if nobody else wrote since we read; otherwise the
 * request is replayed on fresh data. This replaces the per-instance temp file that lost new
 * weddings on Netlify (Part D §28.2, cause 1).
 */
export interface Campaign {
  id: string;
  weddingId: string;
  eventIds: string[];
  guestIds: string[];
  channel: "ai_call" | "whatsapp" | "sms";
  createdAt: string;
  results: Record<string, number>;
  simulated?: boolean;
}

export interface DB {
  rolePolicy?: Policy;
  version: number;
  seededAt?: string;
  /** Signs RSVP links. Set once, never sent to the browser (SHAADI_SECRET overrides it). */
  secret?: string;
  weddings: Wedding[];
  events: WeddingEvent[];
  contacts: Contact[];
  routing: (RoutingRule & { weddingId: string })[];
  vendors: Vendor[];
  vendorApplications: ApplicationRecord[];
  leads: Lead[];
  quotes: Quote[];
  bookings: Booking[];
  decisions: FinalizedVendorRecord[];
  paymentRequests: PaymentRequest[];
  outsidePayments: OutsidePayment[];
  guests: Guest[];
  invites: (InviteOverride & { weddingId: string })[];
  tasks: Task[];
  suggestionStates: (SuggestionState & { weddingId: string })[];
  campaigns: Campaign[];
  communications: HubState[];
  consents: ConsentRecord[];
  audit: AuditEntry[];
  menus: Menu[];
  hotels: HotelBlock[];
  allocations: RoomAllocation[];
  checkins: CheckIn[];
  notices: Notice[];
  listings: ListingRecord[];
  feedback: FeedbackItem[];
  analytics: AnalyticsEvent[];
  passwords?: { username: string; userId: string; salt: string; hash: string }[];
  users: User[];
  otps: OtpChallenge[];
}

const DB_VERSION = 2;
const KEY = "db";

export { newId, nowISO };

export function emptyDB(): DB {
  return {
    version: DB_VERSION,
    rolePolicy: undefined,
    weddings: [],
    events: [],
    contacts: [],
    routing: [],
    vendors: [],
    vendorApplications: [],
    leads: [],
    quotes: [],
    bookings: [],
    decisions: [],
    paymentRequests: [],
    outsidePayments: [],
    guests: [],
    invites: [],
    tasks: [],
    suggestionStates: [],
    campaigns: [],
    communications: [],
    consents: [],
    audit: [],
    menus: [],
    hotels: [],
    allocations: [],
    checkins: [],
    notices: [],
    listings: [],
    feedback: [],
    analytics: [],
    passwords: [],
    users: [],
    otps: [],
  };
}

/** Older documents (v1) are upgraded by re-seeding the demo data; real weddings are kept. */
function normalise(raw: Partial<DB>): DB {
  const db = { ...emptyDB(), ...raw } as DB;
  if (!db.secret) db.secret = crypto.createHash("sha256").update(`${raw.weddings?.find((w) => !w.isDemo)?.createdAt ?? ""}|${raw.vendors?.[0]?.phone ?? ""}|shaadi`).digest("hex");
  if ((raw.version ?? 1) < DB_VERSION) {
    refreshDemo(db);
    db.version = DB_VERSION;
  }
  return db;
}

// ---------------------------------------------------------------- backends
interface Loaded { db: DB; version: string | null }
interface Backend {
  name: string;
  load(): Promise<Loaded | null>;
  /** Returns the new version, or null when someone else wrote first (conflict). */
  save(db: DB, prev: string | null): Promise<string | null>;
  loadSync?(): Loaded | null;
  saveSync?(db: DB, prev: string | null): string | null;
}

function fileBackend(dir: string): Backend {
  const file = path.join(dir, "db.json");
  let memory: { db: DB; v: number } | null = null; // only if the folder is not writable
  const read = (): Loaded | null => {
    if (memory) return { db: structuredClone(memory.db), version: String(memory.v) };
    if (!fs.existsSync(file)) return null;
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    // v1 files were the bare DB; v2 wraps it with a write counter
    return raw && typeof raw === "object" && "doc" in raw ? { db: normalise(raw.doc), version: String(raw.v) } : { db: normalise(raw), version: "0" };
  };
  const write = (db: DB, prev: string | null): string | null => {
    const cur = memory ? String(memory.v) : fs.existsSync(file) ? String(JSON.parse(fs.readFileSync(file, "utf8")).v ?? "0") : null;
    if (cur !== prev) return null;
    const v = (Number(prev) || 0) + 1;
    if (memory) {
      memory = { db: structuredClone(db), v };
      return String(v);
    }
    try {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ v, doc: db }));
      fs.renameSync(tmp, file);
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (!["EROFS", "EACCES", "EPERM", "ENOENT"].includes(code ?? "")) throw e;
      console.warn(`Store: ${dir} is not writable (${code}); keeping data in memory for this instance only`);
      memory = { db: structuredClone(db), v };
    }
    return String(v);
  };
  return { name: `file:${dir}`, load: async () => read(), save: async (db, prev) => write(db, prev), loadSync: read, saveSync: write };
}

function memoryBackend(): Backend {
  let doc: { db: DB; v: number } | null = null;
  const read = () => (doc ? { db: structuredClone(doc.db), version: String(doc.v) } : null);
  const write = (db: DB, prev: string | null) => {
    if ((doc ? String(doc.v) : null) !== prev) return null;
    doc = { db: structuredClone(db), v: (doc?.v ?? 0) + 1 };
    return String(doc.v);
  };
  return { name: "memory", load: async () => read(), save: async (db, prev) => write(db, prev), loadSync: read, saveSync: write };
}

function netlifyBackend(fallback: () => Backend): Backend {
  const store = async () => {
    const { getStore } = await import("@netlify/blobs");
    return getStore({ name: "shaadi-os", consistency: "strong" });
  };
  // If the Blobs context is missing (for example a local `next start` with NETLIFY set), use the
  // file store instead of failing every request.
  let degraded: Backend | null = null;
  const missing = (e: unknown) => (e as Error)?.name === "MissingBlobsEnvironmentError";
  return {
    name: "netlify-blobs",
    async load() {
      if (degraded) return degraded.load();
      try {
        const got = await (await store()).getWithMetadata(KEY, { type: "json" });
        return got ? { db: normalise(got.data), version: got.etag ?? null } : null;
      } catch (e) {
        if (!missing(e)) throw e;
        console.warn("Store: Netlify Blobs is not available here; falling back to a local file");
        degraded = fallback();
        return degraded.load();
      }
    },
    async save(db, prev) {
      if (degraded) return degraded.save(db, prev);
      const s = await store();
      const res = prev === null ? await s.setJSON(KEY, db, { onlyIfNew: true }) : await s.setJSON(KEY, db, { onlyIfMatch: prev });
      return res.modified ? (res.etag ?? String(Date.now())) : null;
    },
  };
}

function postgresBackend(url: string): Backend {
  let ready: Promise<import("pg").Pool> | undefined;
  async function connect() {
    const pg = await import("pg");
    const Pool = pg.Pool ?? pg.default.Pool;
    const pool = new Pool({
      connectionString: url, max: 3, connectionTimeoutMillis: 4000, query_timeout: 5000,
      ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false },
    });
    // Idle sockets can be closed by a pooler between serverless invocations.
    pool.on("error", (error) => console.warn("Postgres idle connection closed", error.name));
    return pool;
  }
  const conn = () => ready ??= connect().catch(error => {
    ready = undefined;
    throw error;
  });
  return {
    name: "postgres",
    async load() {
      const pool = await conn();
      const select = () => pool.query("select doc, version from shaadi_store where key = $1", [KEY]);
      const r = await select().catch(async error => {
        // Only run DDL on a genuinely new database, never on every cold start.
        if (error.code !== "42P01") throw error;
        await pool.query("create table if not exists shaadi_store (key text primary key, doc jsonb not null, version bigint not null, updated_at timestamptz not null default now())");
        return select();
      });
      return r.rows[0] ? { db: normalise(r.rows[0].doc), version: String(r.rows[0].version) } : null;
    },
    async save(doc, prev) {
      const p = await conn();
      const r =
        prev === null
          ? await p.query("insert into shaadi_store (key, doc, version) values ($1, $2, 1) on conflict (key) do nothing returning version", [KEY, JSON.stringify(doc)])
          : await p.query("update shaadi_store set doc = $2, version = version + 1, updated_at = now() where key = $1 and version = $3 returning version", [KEY, JSON.stringify(doc), prev]);
      return r.rows[0] ? String(r.rows[0].version) : null;
    },
  };
}

const ON_NETLIFY = !!(process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT || (globalThis as { netlifyBlobsContext?: unknown }).netlifyBlobsContext || (process.env.SITE_ID && process.env.DEPLOY_ID));
const ON_SERVERLESS = !!(ON_NETLIFY || process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

let backendCache: Backend | null = null;
function backend(): Backend {
  if (backendCache) return backendCache;
  const forced = process.env.SHAADI_STORE;
  const url = process.env.DATABASE_URL;
  if (forced === "memory" || (!forced && process.env.VITEST)) backendCache = memoryBackend();
  else if (forced === "postgres" || (!forced && url)) backendCache = postgresBackend(url!);
  else if (forced === "supabase" || (!forced && process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY)) {
    backendCache = {
      name: "supabase",
      async load() {
        const row = await supabaseStore().load();
        return row && { db: normalise(row.doc), version: row.version };
      },
      save: (doc, prev) => supabaseStore().save(doc, prev),
    };
  }
  else if (forced === "netlify" || (!forced && ON_NETLIFY)) backendCache = netlifyBackend(localFile);
  else backendCache = localFile();
  return backendCache;
}
function localFile(): Backend {
  return fileBackend(process.env.SHAADI_DATA_DIR || (ON_SERVERLESS ? path.join(os.tmpdir(), "shaadi-os") : path.join(process.cwd(), ".data")));
}


export function storeInfo() {
  const b = backend();
  return { backend: b.name, persistent: b.name === "supabase" || b.name === "postgres" || b.name === "netlify-blobs" || (b.name.startsWith("file:") && !ON_SERVERLESS) };
}

// ---------------------------------------------------------------- request lifecycle
interface Ctx { trial: boolean; db: DB; version: string | null; dirty: boolean }
const als = new AsyncLocalStorage<Ctx>();
export function isTrialTransaction() { return als.getStore()?.trial === true; }
/** Latest copy this instance has seen. Pages read it; nothing writes to it directly. */
let snapshot: Loaded | null = null;

const DEMO_MAX_AGE_DAYS = 7;

export class StoreUnavailable extends Error {}

// Blobs can retry for longer than a Netlify invocation. Stop waiting for a read
// before that deadline. A late result must never seed, replace or mutate data.
async function readBackend(b: Backend) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      b.load(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("ReadTimeout")), 6000);
      }),
    ]);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code;
    console.error("Storage read failed", b.name, code ?? (error instanceof Error && error.message === "ReadTimeout" ? "ReadTimeout" : "ConnectionError"));
    throw new StoreUnavailable("Wedding storage is temporarily unavailable. Please try again.");
  } finally {
    clearTimeout(timer);
  }
}

// React scopes this snapshot to one render. Share the page's initial read with
// child components and helpers. Transactions always use their own ALS copy.
const renderState = cache((): { sample?: DB; loaded?: DB } => ({}));
export function sampleForRender() {
  return renderState().sample ??= buildSeedDB(emptyDB());
}

// Keep test writes in a different document, including on the production domain.
// Never put a trial document into the process-wide production snapshot.
let trialBackend: Backend | undefined;
async function requestBackend() {
  if (!(await testAccount())) return backend();
  if (trialBackend) return trialBackend;
  if (backend().name !== "supabase") return trialBackend = process.env.SHAADI_DATA_DIR
    ? fileBackend(path.join(process.env.SHAADI_DATA_DIR, "trial")) : memoryBackend();
  const store = supabaseStore("trial_v1");
  return trialBackend = {
    name: "trial",
    async load() {
      const row = await store.load();
      return row && { db: normalise(row.doc), version: row.version };
    },
    save: (doc, prev) => store.save(doc, prev),
  };
}

function seedTrial(db: DB) {
  const venue = db.vendors.find(v => v.id === db.bookings[0]?.vendorId);
  db.vendorApplications.push({
    id: newId("app"), userId: "trial_vendor", status: "approved", revision: 1, submittedAt: nowISO(), feedback: "",
    profile: { ...emptyProfile(), business: venue?.name ?? "Gulmohar Gardens", category: "venue", city: "jaipur",
      pincode: "302001", capacity: "450", specialties: ["Indoor hall", "Outdoor lawn"], blockedDates: venue?.blockedDates.slice(0, 5) ?? [],
      contact: "Neha Sharma", phone: "+919000000000", email: "venue@example.invalid",
      about: "A garden courtyard and indoor hall for mehendi, sangeet and evening receptions in Jaipur.",
      packages: [{ name: "Garden reception", price: "350000", includes: "Lawn, mandap, seating and lighting for 300 guests." }] },
  });
  for (const w of db.weddings) {
    const weddingId = w.id;
    db.communications.push({ weddingId, reports: [], lastRun: {}, schedule: { enabled: ["schedule"], hour: 10 } });
    for (const [index, name] of ["onboarding_started", "onboarding_completed", "guests_imported", "lead_shared", "rsvp_received"].entries()) {
      const at = new Date(Date.now() - (6 - index) * 3600000).toISOString();
      db.analytics.push({ id: newId("ae"), name, at, weddingId, demo: true, props: {} });
      db.audit.push({ id: newId("au"), actor: "owner", action: name, entity: "wedding", entityId: weddingId, weddingId, at });
    }
  }
  db.feedback.push({ id: newId("fb"), type: "idea", area: "Guests", message: "Group arrivals by train so we can plan station pickups.", weddingId: "wed_demo_hindu", status: "under_review", votes: 8, public: true, createdAt: nowISO() });
}

async function loadOrSeed(b: Backend): Promise<Loaded> {
  for (let i = 0; i < 3; i++) {
    const got = await readBackend(b);
    if (got) return got;
    const seeded = buildSeedDB(emptyDB());
    if (b === trialBackend) seedTrial(seeded);
    const v = await b.save(seeded, null);
    if (v !== null) return { db: seeded, version: v };
  }
  throw new Error("Could not initialise the store");
}

/** Load once per render if nothing is loaded yet (headers, small server components). */
export async function ensureLoaded() {
  if (!als.getStore() && !renderState().sample && !snapshot) await loadDB();
}

/** Load the latest data for a page render. Refreshes the shared demo weddings once a week. */
export async function loadDB(): Promise<DB> {
  const b = await requestBackend();
  let got = await loadOrSeed(b);
  const age = got.db.seededAt ? (Date.now() - new Date(got.db.seededAt).getTime()) / 86_400_000 : Infinity;
  if (age > DEMO_MAX_AGE_DAYS) {
    await transaction(() => mutate((db) => refreshDemo(db)));
    got = await loadOrSeed(b);
  }
  if (b !== trialBackend) snapshot = got;
  renderState().loaded = got.db;
  return got.db;
}

/**
 * Run fn with a private copy of the database; if it changed anything, write it back. On a
 * write conflict the whole function runs again on fresh data, so fn must be repeatable.
 */
export async function transaction<T>(fn: () => T | Promise<T>): Promise<T> {
  const b = await requestBackend();
  for (let attempt = 0; attempt < 5; attempt++) {
    const got = await loadOrSeed(b);
    const ctx: Ctx = { trial: b === trialBackend, db: got.db, version: got.version, dirty: false };
    const out = await als.run(ctx, fn);
    if (!ctx.dirty) {
      if (b !== trialBackend) snapshot = got;
      return out;
    }
    const v = await b.save(ctx.db, ctx.version);
    if (v !== null) {
      if (b !== trialBackend) snapshot = { db: ctx.db, version: v };
      return out;
    }
    await new Promise((r) => setTimeout(r, 40 * (attempt + 1) + Math.random() * 60));
  }
  throw new Error("The planner is busy saving other changes. Please try again.");
}

export function readDB(): DB {
  const c = als.getStore();
  if (c) return c.db;
  const { sample, loaded } = renderState();
  if (sample) return sample;
  if (loaded) return loaded;
  const b = backend();
  if (b.loadSync) {
    // local and test backends read synchronously, so callers outside a request still work
    let got = b.loadSync();
    if (!got) {
      b.saveSync!(buildSeedDB(emptyDB()), null);
      got = b.loadSync()!;
    }
    snapshot = got;
    return got.db;
  }
  if (snapshot) return snapshot.db;
  throw new Error("Store not loaded: call loadDB() before rendering");
}

/** Change data. Inside a transaction the change is saved when the request finishes. */
export function mutate<T>(fn: (db: DB) => T): T {
  const c = als.getStore();
  if (c) {
    const out = fn(c.db);
    c.dirty = true;
    return out;
  }
  const b = backend();
  if (!b.saveSync) throw new Error("mutate() must run inside transaction() on this backend");
  for (let i = 0; i < 5; i++) {
    const got = b.loadSync!() ?? { db: buildSeedDB(emptyDB()), version: null };
    const out = fn(got.db);
    const v = b.saveSync(got.db, got.version);
    if (v !== null) {
      snapshot = { db: got.db, version: v };
      return out;
    }
  }
  throw new Error("Write conflict");
}

/** Wipe everything back to the seed (tests and local development only). */
export function resetDB() {
  mutate((db) => {
    Object.assign(db, buildSeedDB(emptyDB()));
  });
}

/**
 * Restore the shared demo weddings and sample vendors to their seeded state. Real weddings
 * and everything they created are untouched.
 */
export function refreshDemo(db: DB) {
  const demo = new Set<string>(DEMO_WEDDING_IDS);
  const fresh = buildSeedDB(emptyDB());
  const scoped = [
    "events", "contacts", "routing", "leads", "quotes", "bookings", "decisions", "paymentRequests", "outsidePayments",
    "guests", "invites", "tasks", "suggestionStates", "campaigns", "communications", "consents", "menus", "hotels", "allocations", "checkins", "notices", "listings",
  ] as const;
  for (const k of scoped) {
    const rows = ((db[k] ?? []) as { weddingId?: string }[]).filter((r) => !r.weddingId || !demo.has(r.weddingId));
    (db as unknown as Record<string, unknown[]>)[k] = [...rows, ...(fresh[k] as unknown[])];
  }
  db.weddings = [...(db.weddings ?? []).filter((w) => !demo.has(w.id)), ...fresh.weddings];
  db.vendors = fresh.vendors;
  db.seededAt = fresh.seededAt;
  db.audit = db.audit ?? [];
  db.audit.push({ id: newId("au"), at: nowISO(), actor: "system", action: "demo_reset", entity: "demo", entityId: "all" });
}

export function audit(db: DB, entry: Omit<AuditEntry, "id" | "at">) {
  db.audit.push({ id: newId("au"), at: nowISO(), ...entry });
  if (db.audit.length > 3000) db.audit.splice(0, db.audit.length - 3000);
}

/** Server-side analytics (Part B §18): our own event table. Never names, phones or free text. */
export function track(db: DB, name: string, props: Record<string, string | number | boolean | undefined> = {}, weddingId?: string) {
  const w = weddingId ? db.weddings.find((x) => x.id === weddingId) : undefined;
  db.analytics.push({ id: newId("ae"), name, at: nowISO(), weddingId, demo: !!w?.isDemo, props });
  if (db.analytics.length > 8000) db.analytics.splice(0, db.analytics.length - 8000);
}
