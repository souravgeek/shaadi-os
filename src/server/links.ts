import crypto from "node:crypto";
import { readDB } from "./store";

/** Personal RSVP links per household (Part A §5.3): signed, no login, one household only. */
function secret() {
  return process.env.SHAADI_SECRET || readDB().secret || "dev-only-secret";
}
const sign = (s: string) => crypto.createHmac("sha256", secret()).update(s).digest("base64url").slice(0, 22);

export function rsvpToken(weddingId: string, household: string) {
  const h = Buffer.from(household, "utf8").toString("base64url");
  return `${weddingId}.${h}.${sign(`${weddingId}|${household}`)}`;
}

export function readRsvpToken(token: string): { weddingId: string; household: string } | null {
  const [weddingId, h, sig] = token.split(".");
  if (!weddingId || !h || !sig) return null;
  const household = Buffer.from(h, "base64url").toString("utf8");
  const expected = sign(`${weddingId}|${household}`);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  return { weddingId, household };
}
