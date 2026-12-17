import { portals } from "@/domain/portals";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { User } from "@/domain/types";
import { BadRequest } from "./errors";
import { ensureLoaded, mutate, newId, nowISO, readDB, track } from "./store";

/**
 * Accounts (Part B §17): phone number with a one-time code, or Google. No passwords. One account
 * can have both. Sessions are signed cookies; "sign out everywhere" bumps a version on the user.
 *
 * Phone codes are sent through MSG91 (MSG91_AUTH_KEY + MSG91_TEMPLATE_ID, a DLT-approved template).
 * Google needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. Each method switches on when its keys
 * are set; until then the sign-in page says so.
 */
const SESSION = "sid";
const SESSION_DAYS = 60;
const OTP_TTL_MIN = 10;
const OTP_MAX_TRIES = 5;
const RESEND_SECONDS = 30;

const onNetlify = () => !!(process.env.NETLIFY || process.env.CONTEXT || process.env.NETLIFY_BLOBS_CONTEXT);
export function authConfig() {
  const sms = !!(process.env.MSG91_AUTH_KEY && process.env.MSG91_TEMPLATE_ID);
  // Development only: show the code on screen instead of sending an SMS. Refused on Netlify.
  const devPhone = !sms && process.env.SHAADI_OTP_DEV === "1" && !onNetlify();
  return { phone: sms || devPhone, devPhone, google: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) };
}

function secret() {
  return process.env.SHAADI_SECRET || readDB().secret || "dev-only-secret";
}
const hmac = (s: string) => crypto.createHmac("sha256", secret()).update(s).digest("base64url");
const safeEq = (a: string, b: string) => Buffer.byteLength(a) === Buffer.byteLength(b) && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

// ---------------------------------------------------------------- sessions
export async function hasSessionCookie() {
  return (await cookies()).has(SESSION);
}

export async function currentUser(): Promise<User | null> {
  const raw = (await cookies()).get(SESSION)?.value;
  if (!raw) return null;
  const [body, sig] = raw.split(".");
  await ensureLoaded();
  if (!body || !sig || !safeEq(sig, hmac(body))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as { u: string; v: number; exp: number };
    if (Date.now() > p.exp) return null;
    const user = readDB().users.find((x) => x.id === p.u);
    return user && user.sessionVersion === p.v ? user : null;
  } catch {
    return null;
  }
}

export async function startSession(user: User) {
  const body = Buffer.from(JSON.stringify({ u: user.id, v: user.sessionVersion, exp: Date.now() + SESSION_DAYS * 86_400_000 })).toString("base64url");
  (await cookies()).set(SESSION, `${body}.${hmac(body)}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_DAYS * 86_400 });
}

export async function endSession(everywhere: boolean) {
  const u = await currentUser();
  if (u && everywhere) mutate((db) => {
    const x = db.users.find((y) => y.id === u.id);
    if (x) x.sessionVersion += 1;
  });
  (await cookies()).delete(SESSION);
}

// ---------------------------------------------------------------- phone OTP
/** +91 for 10-digit Indian mobiles; other countries need the + prefix (NRI family). */
export function normalisePhone(input: string): string | null {
  const t = (input ?? "").trim();
  const d = t.replace(/\D/g, "");
  if (/^[6-9]\d{9}$/.test(d)) return `+91${d}`;
  if (/^91[6-9]\d{9}$/.test(d)) return `+${d}`;
  if (t.startsWith("+") && d.length >= 8 && d.length <= 15) return `+${d}`;
  return null;
}

const otpHash = (phone: string, code: string) => hmac(`otp|${phone}|${code}`);

async function sendSms(phone: string, code: string) {
  const key = process.env.MSG91_AUTH_KEY;
  const template = process.env.MSG91_TEMPLATE_ID;
  if (!key || !template) return;
  const url = `https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(template)}&mobile=${phone.replace("+", "")}&otp=${code}&otp_expiry=${OTP_TTL_MIN}`;
  const r = await fetch(url, { method: "POST", headers: { authkey: key, "content-type": "application/json" }, body: "{}", signal: AbortSignal.timeout(8000) });
  const j = (await r.json().catch(() => ({}))) as { type?: string; message?: string };
  if (!r.ok || j.type === "error") throw new BadRequest("We couldn't send the code. Check the number, or try Google sign-in.");
}

/** Create a challenge and send the code. Returns the code only in development mode. */
export async function startOtp(rawPhone: string) {
  const cfg = authConfig();
  if (!cfg.phone) throw new BadRequest("Phone sign-in isn't switched on yet. Use Google for now.");
  const phone = normalisePhone(rawPhone);
  if (!phone) throw new BadRequest("Enter a 10-digit mobile number (or +country code for numbers outside India).");
  const code = String(crypto.randomInt(100000, 1000000));
  mutate((db) => {
    const prev = db.otps.find((o) => o.phone === phone);
    if (prev && Date.now() - new Date(prev.sentAt).getTime() < RESEND_SECONDS * 1000) throw new BadRequest(`Please wait ${RESEND_SECONDS} seconds before asking for a new code.`);
    db.otps = db.otps.filter((o) => o.phone !== phone && new Date(o.expiresAt).getTime() > Date.now());
    db.otps.push({ phone, codeHash: otpHash(phone, code), expiresAt: new Date(Date.now() + OTP_TTL_MIN * 60_000).toISOString(), attempts: 0, sentAt: nowISO() });
  });
  await sendSms(phone, code);
  return { phone, resendIn: RESEND_SECONDS, devCode: cfg.devPhone ? code : undefined };
}

/** Check a code. Wrong codes count towards the limit even though the request fails. */
export function verifyOtp(rawPhone: string, code: string): { ok: true; phone: string } | { ok: false; error: string } {
  const phone = normalisePhone(rawPhone);
  if (!phone) return { ok: false, error: "That number doesn't look right." };
  return mutate((db) => {
    const ch = db.otps.find((o) => o.phone === phone);
    if (!ch || new Date(ch.expiresAt).getTime() < Date.now()) return { ok: false as const, error: "The code has expired. Ask for a new one." };
    if (ch.attempts >= OTP_MAX_TRIES) return { ok: false as const, error: "Too many wrong tries. Ask for a new code." };
    if (!safeEq(otpHash(phone, String(code).trim()), ch.codeHash)) {
      ch.attempts += 1;
      track(db, "otp_failed", {});
      return { ok: false as const, error: `That code isn't right. ${OTP_MAX_TRIES - ch.attempts} tries left.` };
    }
    db.otps = db.otps.filter((o) => o.phone !== phone);
    return { ok: true as const, phone };
  });
}

// ---------------------------------------------------------------- accounts
/**
 * Sign in with a verified identity. If someone is already signed in, the identity is linked to
 * their account instead (one account, several methods).
 */
export function signInWith(identity: { phone?: string; googleSub?: string; email?: string; name?: string }, current: User | null): User {
  return mutate((db) => {
    const owner = db.users.find((u) => (identity.phone && u.phone === identity.phone) || (identity.googleSub && u.googleSub === identity.googleSub));
    if (current) {
      if (owner && owner.id !== current.id) throw new BadRequest(identity.phone ? "This number is already linked to another account." : "This Google account is already linked to another account.");
      const me = db.users.find((u) => u.id === current.id)!;
      if (identity.phone) me.phone = identity.phone;
      if (identity.googleSub) Object.assign(me, { googleSub: identity.googleSub, email: me.email ?? identity.email, name: me.name ?? identity.name });
      me.lastSeenAt = nowISO();
      return me;
    }
    if (owner) {
      owner.lastSeenAt = nowISO();
      if (identity.email && !owner.email) owner.email = identity.email;
      track(db, "login_completed", { method: identity.phone ? "phone" : "google" });
      return owner;
    }
    // An email already used with Google: attach instead of creating a second account.
    const byEmail = identity.email ? db.users.find((u) => u.email?.toLowerCase() === identity.email!.toLowerCase()) : undefined;
    if (byEmail) {
      Object.assign(byEmail, { googleSub: byEmail.googleSub ?? identity.googleSub, lastSeenAt: nowISO() });
      return byEmail;
    }
    const u: User = { id: newId("usr"), phone: identity.phone, googleSub: identity.googleSub, email: identity.email, name: identity.name, createdAt: nowISO(), lastSeenAt: nowISO(), sessionVersion: 1, memberships: [] };
    db.users.push(u);
    track(db, "signup_completed", { method: identity.phone ? "phone" : "google" });
    return u;
  });
}

export function addMembership(userId: string, m: { weddingId: string; kind: "owner" | "member"; contactId?: string }) {
  return mutate((db) => {
    const u = db.users.find((x) => x.id === userId);
    if (!u) return;
    u.memberships = u.memberships.filter((x) => x.weddingId !== m.weddingId || (x.kind === "owner" && m.kind === "member"));
    if (!u.memberships.some((x) => x.weddingId === m.weddingId)) u.memberships.push({ ...m, addedAt: nowISO() });
  });
}

/** After sign-in: where to go (Part B §17.2 decision tree). */
export function landingFor(user: User, next?: string): string {
  if (!user.consentAt) return "/account/welcome";
  if (next && /^\/(?![\/\\])/.test(next) && !/[\r\n\t]/.test(next)) return next;
  if (user.roleType && Object.hasOwn(portals, user.roleType)) return portals[user.roleType];
  const live = user.memberships.filter((m) => readDB().weddings.some((w) => w.id === m.weddingId));
  if (live.length === 1) return `/w/${live[0].weddingId}`;
  return live.length ? "/account" : "/account/welcome";
}

export function googleAuthUrl(origin: string, state: string) {
  const p = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: `${origin}/api/auth/google/callback`, response_type: "code", scope: "openid email profile", state, prompt: "select_account" });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

/** Exchange the code. The ID token comes straight from Google over TLS, so its claims are trusted after the aud and iss checks. */
export async function googleIdentity(origin: string, code: string) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: `${origin}/api/auth/google/callback`, grant_type: "authorization_code" }),
    signal: AbortSignal.timeout(8000),
  });
  const j = (await r.json()) as { id_token?: string; error?: string };
  if (!j.id_token) throw new BadRequest("Google sign-in didn't complete. Please try again.");
  const claims = JSON.parse(Buffer.from(j.id_token.split(".")[1], "base64url").toString()) as { sub: string; email?: string; email_verified?: boolean; name?: string; aud: string; iss: string; exp: number };
  if (claims.aud !== process.env.GOOGLE_CLIENT_ID || !["accounts.google.com", "https://accounts.google.com"].includes(claims.iss) || claims.exp * 1000 < Date.now()) throw new BadRequest("Google sign-in couldn't be verified.");
  return { googleSub: claims.sub, email: claims.email_verified ? claims.email : undefined, name: claims.name };
}

export const stateCookie = { name: "gstate", sign: (v: string) => `${v}.${hmac(v)}`, read: (raw?: string) => { if (!raw) return null; const i = raw.lastIndexOf("."); const v = raw.slice(0, i); return safeEq(raw.slice(i + 1), hmac(v)) ? v : null; } };
