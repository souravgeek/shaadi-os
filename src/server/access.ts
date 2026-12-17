import { testAccount } from "./testAccounts";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { setClockOffset } from "@/domain/dates";
import { allows, grantsFor, roleOf, whoCan, type Capability } from "@/domain/permissions";
import type { ActorRole, Contact, Side, Wedding } from "@/domain/types";
import { currentUser } from "./auth";
import { Forbidden, NotFound } from "./errors";
import { loadDB, readDB, sampleForRender, StoreUnavailable } from "./store";

/**
 * Who is looking at a wedding, and as which role.
 *
 * There are no passwords or SMS logins yet (Part B §17 needs an SMS/Google provider). Until then:
 *  - Demo weddings are public. The "Viewing as" switch picks one of the seeded family members,
 *    and every request goes through the same permission checks as a real member.
 *  - A real wedding belongs to the device that created it: we keep a random owner key in an
 *    http-only cookie and store only its SHA-256. Family members join through an invite link
 *    that carries their own key. Anyone else gets "This wedding is private".
 */
export const DEMO_IDS = new Set(["wed_demo_hindu", "wed_demo_muslim"]);
export const isDemoId = (id?: string) => !!id && DEMO_IDS.has(id);

export const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const newKey = () => crypto.randomBytes(18).toString("base64url");

export interface Viewer {
  role: ActorRole;
  permissions?: Capability[];
  contactId?: string;
  name: string;
  relation?: string;
  side?: Side;
  via: "demo" | "owner" | "member" | "admin";
  readOnly: boolean;
}

const COOKIE_KEYS = "wk";
const COOKIE_PERSONA = "persona";
const COOKIE_ADMIN = "adm";
export const COOKIE_CLOCK = "tt";

export async function readKeys(): Promise<Record<string, string>> {
  try {
    const raw = (await cookies()).get(COOKIE_KEYS)?.value;
    return raw ? (JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** Remember this device's key for a wedding (owner "o.<key>" or member "m.<contactId>.<key>"). */
export async function rememberKey(weddingId: string, token: string) {
  const keys = await readKeys();
  keys[weddingId] = token;
  (await cookies()).set(COOKIE_KEYS, Buffer.from(JSON.stringify(keys)).toString("base64url"), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
  });
}

export async function forgetKey(weddingId: string) {
  const keys = await readKeys();
  delete keys[weddingId];
  (await cookies()).set(COOKIE_KEYS, Buffer.from(JSON.stringify(keys)).toString("base64url"), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 400 });
}

// An expiring, signed cookie keeps the administrator's key off the device.
const ADMIN_TTL = 12 * 60 * 60;
const signature = (key: string, expiry: string) => crypto.createHmac("sha256", key).update("admin-session:" + expiry).digest("hex");

export async function startAdminSession(input: string) {
  const key = process.env.ADMIN_KEY;
  if (!key || typeof input !== "string" || !crypto.timingSafeEqual(Buffer.from(sha256(input)), Buffer.from(sha256(key)))) return false;
  const expiry = String(Date.now() + ADMIN_TTL * 1000);
  (await cookies()).set(COOKIE_ADMIN, expiry + "." + signature(key, expiry), {
    httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", maxAge: ADMIN_TTL,
  });
  return true;
}

export async function hasAdminSession() {
  const key = process.env.ADMIN_KEY;
  const value = (await cookies()).get(COOKIE_ADMIN)?.value;
  if (!key || !value || !/^\d+\.[a-f0-9]{64}$/.test(value)) return false;
  const [expiry, signed] = value.split(".");
  return Number(expiry) > Date.now() && crypto.timingSafeEqual(Buffer.from(signed), Buffer.from(signature(key, expiry)));
}

export async function isRealAdmin(): Promise<boolean> {
  if (await testAccount()) return false;
  if (await hasAdminSession()) return true;
  const allow = (process.env.ADMIN_EMAILS ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!allow.length) return false;
  const u = await currentUser();
  return !!(u?.googleSub && u.email && allow.includes(u.email.toLowerCase()));
}

/**
 * Demo admin: the console opened from the Demo panel. It shows sample data only and never real
 * couples, feedback contacts or phone numbers. Turn it off with SHAADI_DEMO_ADMIN=off.
 */
export const demoAdminAllowed = () => process.env.SHAADI_DEMO_ADMIN !== "off";

export async function adminMode(): Promise<"real" | "demo" | null> {
  const test = await testAccount();
  if (test) return test.portal === null ? "demo" : null;
  if (await isRealAdmin()) return "real";
  return demoAdminAllowed() ? "demo" : null;
}

function personFrom(c: Contact | undefined, via: Viewer["via"], fallbackRole: ActorRole = "owner"): Viewer {
  if (!c) return { role: fallbackRole, name: "Couple", via, readOnly: false };
  return { role: roleOf(c), contactId: c.id, name: c.name, relation: c.relation, side: c.side, via, readOnly: false };
}

/** Resolve the viewer for a wedding from cookies. Returns null when the device has no access. */
export async function viewerFor(wedding: Wedding, contacts: Contact[]): Promise<Viewer | null> {
  const viewer = await resolveIdentity(wedding, contacts);
  if (!viewer) return null;
  return { ...viewer, permissions: grantsFor(viewer.role, readDB().rolePolicy) };
}

async function resolveIdentity(wedding: Wedding, contacts: Contact[]): Promise<Viewer | null> {
  const jar = await cookies();
  const test = await testAccount();
  if (test) {
    if (!isDemoId(wedding.id)) return null;
    if (!test.portal) return { role: "admin", name: "Sample admin", via: "admin", readOnly: true };
    const contact = contacts.find(c => roleOf(c) === test.member);
    return contact ? personFrom(contact, "demo") : null;
  }
  const persona = jar.get(COOKIE_PERSONA)?.value;
  const owners = contacts.filter((c) => roleOf(c) === "owner");
  if (wedding.isDemo || isDemoId(wedding.id)) {
    if (persona === "admin") return { role: "admin", name: "Support (demo admin)", via: "admin", readOnly: true };
    const chosen = contacts.find((c) => c.id === persona);
    return personFrom(chosen ?? owners[0], "demo");
  }
  const token = (await readKeys())[wedding.id];
  if (token?.startsWith("o.") && wedding.ownerKeyHash && sha256(token.slice(2)) === wedding.ownerKeyHash) {
    // An owner may preview what a family member sees, by persona, without leaving the workspace.
    const preview = contacts.find((c) => c.id === persona && roleOf(c) !== "owner");
    if (preview) return { ...personFrom(preview, "owner"), via: "owner" };
    return personFrom(owners[0], "owner");
  }
  if (token?.startsWith("m.")) {
    const [, contactId, key] = token.split(".");
    const c = contacts.find((x) => x.id === contactId);
    if (c?.inviteKeyHash && sha256(key) === c.inviteKeyHash) return personFrom(c, "member");
  }
  // Signed-in account: works on any device (Part B §17).
  const user = await currentUser();
  const m = user?.memberships.find((x) => x.weddingId === wedding.id);
  if (m?.kind === "owner") {
    const preview = contacts.find((c) => c.id === persona && roleOf(c) !== "owner");
    if (preview) return { ...personFrom(preview, "owner"), via: "owner" };
    return personFrom(owners[0], "owner");
  }
  if (m?.kind === "member") {
    const c = contacts.find((x) => x.id === m.contactId);
    if (c) return personFrom(c, "member");
  }
  if (await isRealAdmin()) return { role: "admin", name: "Support", via: "admin", readOnly: true };
  return null;
}

/** For API routes: load the wedding, resolve the viewer, set the demo clock, check a capability. */
export async function guard(weddingId: string, cap?: Capability): Promise<Viewer> {
  const db = readDB();
  const wedding = db.weddings.find((w) => w.id === weddingId);
  if (!wedding) throw new NotFound("Wedding not found");
  const contacts = db.contacts.filter((c) => c.weddingId === weddingId);
  const viewer = await viewerFor(wedding, contacts);
  if (!viewer) throw new Forbidden("This wedding is private. Ask the couple for an invite link.");
  if (cap && (viewer.readOnly || !allows(viewer, cap))) {
    throw new Forbidden(viewer.readOnly ? "Support view is read-only." : `Your role can't do this. Ask ${whoCan(cap, contacts, db.rolePolicy)}.`);
  }
  return viewer;
}

/** For pages: load data, then resolve access. */
export async function pageViewer(weddingId: string) {
  let offline = false;
  const db = await loadDB().catch(error => {
    if (!(error instanceof StoreUnavailable) || !isDemoId(weddingId)) throw error;
    offline = true;
    return sampleForRender();
  });
  await applyClock(weddingId);
  const wedding = db.weddings.find((w) => w.id === weddingId);
  if (!wedding) return { wedding: undefined, viewer: null };
  const viewer = await viewerFor(wedding, db.contacts.filter((c) => c.weddingId === weddingId));
  if (offline && viewer) viewer.readOnly = true;
  return { wedding, viewer, offline };
}

/** Time travel only ever applies inside the shared demo weddings. */
export async function applyClock(weddingId?: string) {
  if (!isDemoId(weddingId)) return setClockOffset(0);
  const v = Number((await cookies()).get(COOKIE_CLOCK)?.value ?? 0);
  setClockOffset(Number.isFinite(v) ? v : 0);
}

/**
 * When someone signs in, the weddings this device holds keys for become part of their account,
 * so they open on any device from then on (claims the draft, Part B §17.2).
 */
export async function claimDeviceWeddings(userId: string, add: (m: { weddingId: string; kind: "owner" | "member"; contactId?: string }) => void) {
  const keys = await readKeys();
  const db = readDB();
  for (const [weddingId, token] of Object.entries(keys)) {
    const w = db.weddings.find((x) => x.id === weddingId);
    if (!w) continue;
    if (token.startsWith("o.") && w.ownerKeyHash && sha256(token.slice(2)) === w.ownerKeyHash) add({ weddingId, kind: "owner" });
    else if (token.startsWith("m.")) {
      const [, contactId, key] = token.split(".");
      const c = db.contacts.find((x) => x.id === contactId && x.weddingId === weddingId);
      if (c?.inviteKeyHash && sha256(key) === c.inviteKeyHash) add({ weddingId, kind: "member", contactId });
    }
  }
  void userId;
}
