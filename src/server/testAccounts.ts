import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { MemberRole } from "@/domain/types";
import type { PortalRole } from "@/domain/portals";

// Test identities are never real users or admin sessions. Resolve contacts
// by role on every request so a weekly refresh can safely replace their IDs.
export const identities = {
  "test.couple": { portal: "couple", member: "owner", label: "Couple" },
  "test.family": { portal: "family", member: "family", label: "Family" },
  "test.primary": { portal: "family", member: "primary_contact", label: "Primary contact" },
  "test.planner": { portal: "planner", member: "coordinator", label: "Planner" },
  "test.vendor": { portal: "vendor", member: null, label: "Vendor" },
  "test.admin": { portal: null, member: null, label: "Sample admin" },
} as const satisfies Record<string, { portal: PortalRole | null; member: MemberRole | null; label: string }>;

type Login = keyof typeof identities;
const key = () => process.env.SHAADI_TEST_KEY;
const sign = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("base64url");
const matches = (a: string, b: string) => Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const isLogin = (v: string): v is Login => Object.hasOwn(identities, v);

export function testLogin(username: string, password: string) {
  const secret = key();
  if (!secret || secret.length < 32 || !isLogin(username)) return null;
  return matches(password, sign(secret, "password:" + username).slice(0, 20)) ? username : null;
}

export async function startTest(login: Login) {
  const jar = await cookies();
  const token = login + ":" + (Date.now() + 8 * 3600_000);
  jar.set("trial", token + ":" + sign(key()!, "session:" + token), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 8 * 3600, path: "/",
  });
}

export async function testAccount() {
  const secret = key();
  if (!secret || secret.length < 32) return null;
  const raw = (await cookies()).get("trial")?.value;
  if (!raw) return null;
  const [login, expiry, signature, extra] = raw.split(":");
  if (!isLogin(login) || !(Number(expiry) > Date.now()) || extra !== undefined || !signature ||
    !matches(signature, sign(secret, "session:" + login + ":" + expiry))) return null;
  return identities[login];
}
