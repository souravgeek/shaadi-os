import crypto from "node:crypto";
import { cookies } from "next/headers";
import { setClockOffset } from "@/domain/dates";
import { can, roleOf, whoCan, type Capability } from "@/domain/permissions";
import type { ActorRole, Contact, Side, Wedding } from "@/domain/types";
import { Forbidden, NotFound } from "./errors";
import { loadDB, readDB } from "./store";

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

/** A real admin holds the ADMIN_KEY (set it in the hosting environment). */
export async function isRealAdmin(): Promise<boolean> {
  const key = process.env.ADMIN_KEY;
  if (!key) return false;
  const got = (await cookies()).get(COOKIE_ADMIN)?.value;
  return !!got && got.length === key.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(key));
}

/**
 * Demo admin: the console opened from the Demo panel. It shows sample data only and never real
 * couples, feedback contacts or phone numbers. Turn it off with SHAADI_DEMO_ADMIN=off.
 */
export const demoAdminAllowed = () => process.env.SHAADI_DEMO_ADMIN !== "off";

export async function adminMode(): Promise<"real" | "demo" | null> {
  if (await isRealAdmin()) return "real";
  return demoAdminAllowed() ? "demo" : null;
}

function personFrom(c: Contact | undefined, via: Viewer["via"], fallbackRole: ActorRole = "owner"): Viewer {
  if (!c) return { role: fallbackRole, name: "Couple", via, readOnly: false };
  return { role: roleOf(c), contactId: c.id, name: c.name, relation: c.relation, side: c.side, via, readOnly: false };
}

/** Resolve the viewer for a wedding from cookies. Returns null when the device has no access. */
export async function viewerFor(wedding: Wedding, contacts: Contact[]): Promise<Viewer | null> {
  const jar = await cookies();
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
  if (cap && (viewer.readOnly || !can(viewer.role, cap))) {
    throw new Forbidden(viewer.readOnly ? "Support view is read-only." : `Your role can't do this. Ask ${whoCan(cap, contacts)}.`);
  }
  return viewer;
}

/** For pages: load data, then resolve access. */
export async function pageViewer(weddingId: string) {
  await loadDB();
  await applyClock(weddingId);
  const db = readDB();
  const wedding = db.weddings.find((w) => w.id === weddingId);
  if (!wedding) return { wedding: undefined, viewer: null };
  return { wedding, viewer: await viewerFor(wedding, db.contacts.filter((c) => c.weddingId === weddingId)) };
}

/** Time travel only ever applies inside the shared demo weddings. */
export async function applyClock(weddingId?: string) {
  if (!isDemoId(weddingId)) return setClockOffset(0);
  const v = Number((await cookies()).get(COOKIE_CLOCK)?.value ?? 0);
  setClockOffset(Number.isFinite(v) ? v : 0);
}
