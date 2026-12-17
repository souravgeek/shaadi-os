import { testAccount } from "./testAccounts";
import { cookies } from "next/headers";
import { capacityLabel, emptyProfile, validateStage, type Application, type Profile } from "@/domain/vendorApplication";
import { newKey, sha256 } from "./access";
import { currentUser, normalisePhone } from "./auth";
import { BadRequest, Forbidden, NotFound } from "./errors";
import { audit, mutate, newId, nowISO, readDB } from "./store";

export type ApplicationRecord = Application & { userId?: string; ownerKeyHash?: string };
type Owner = { userId: string } | { ownerKeyHash: string };
const COOKIE = "vendor_access";

export async function vendorAccess(create = false) {
  if ((await testAccount())?.portal === "vendor") return { userId: "trial_vendor" };
  const user = await currentUser();
  if (user) return { userId: user.id };
  const jar = await cookies();
  let key = jar.get(COOKIE)?.value;
  if (!key && create) {
    key = newKey();
    jar.set(COOKIE, key, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 365 * 86400 });
  }
  return key ? { ownerKeyHash: sha256(key) } : null;
}

function owns(row: ApplicationRecord, owner: Owner) {
  return "userId" in owner ? row.userId === owner.userId : row.ownerKeyHash === owner.ownerKeyHash;
}

export function applicantView(row: ApplicationRecord): Application {
  const { userId: _user, ownerKeyHash: _key, ...view } = row;
  return view;
}

export function myApplication(owner: Owner | null) {
  const row = owner && readDB().vendorApplications.find(a => owns(a, owner));
  return row ? applicantView(row) : null;
}

// Reconstruct the submitted fields. Identity, moderation and pricing units are server-controlled.
function parseProfile(input: Profile) {
  if (!input || typeof input !== "object") throw new BadRequest("Your profile is missing.");
  const str = (v: unknown) => {
    if (typeof v !== "string" || v.length > 1000) throw new BadRequest("Invalid profile field.");
    return v.trim();
  };
  const list = (v: unknown) => {
    if (!Array.isArray(v) || v.length > 30) throw new BadRequest("Check your selections.");
    return [...new Set(v.map(str))];
  };
  const p = emptyProfile();
  for (const key of ["business","category","city","pincode","capacity","about","portfolio","contact","phone","email","travel","custom"] as const) p[key] = str(input[key]);
  p.areas = list(input.areas);
  p.specialties = list(input.specialties);
  p.blockedDates = list(input.blockedDates).sort();
  if (!capacityLabel(p.category)) p.capacity = "";
  if (typeof input.quoteOnly !== "boolean" || !Array.isArray(input.packages) || input.packages.length > 3) throw new BadRequest("Check your packages.");
  p.quoteOnly = input.quoteOnly;
  p.packages = p.quoteOnly ? [] : input.packages.map(o => ({ name: str(o?.name), price: str(o?.price), includes: str(o?.includes) }));
  for (let step = 0; step < 4; step++) {
    const error = validateStage(p, step);
    if (error) throw new BadRequest(error);
  }
  p.phone = normalisePhone(p.phone.replace(/[\s()-]/g, ""))!;
  p.email = p.email.toLowerCase();
  return p;
}

export function submitApplication(owner: Owner, input: { profile: Profile; consent: boolean; revision: number }) {
  if (input?.consent !== true) throw new BadRequest("Confirm that you manage this business and agree to publication after review.");
  const profile = parseProfile(input.profile);
  return mutate(db => {
    const prior = db.vendorApplications.find(a => owns(a, owner));
    if (input.revision !== (prior?.revision ?? 0)) throw new BadRequest("This application has changed. Reload to see its latest status.");
    if (db.vendorApplications.some(a => a !== prior && a.profile.phone === profile.phone && a.profile.category === profile.category))
      throw new BadRequest("This number already has an application for that service. Return on the original device or contact support.");
    const row: ApplicationRecord = {
      ...owner, id: prior?.id ?? newId("partner"), revision: input.revision + 1, submittedAt: nowISO(), status: "pending", feedback: "", profile,
    };
    if (prior) Object.assign(prior, row);
    else db.vendorApplications.push(row);
    audit(db, { actor: "vendor", action: "vendor_submitted", entity: "vendor_application", entityId: row.id });
    return applicantView(row);
  });
}

export function withdrawApplication(owner: Owner | null, revision: number) {
  if (!owner) throw new Forbidden("Open your own application to withdraw it.");
  return mutate(db => {
    const row = db.vendorApplications.find(a => owns(a, owner));
    if (!row) throw new NotFound("Application not found.");
    if (row.revision !== revision) throw new BadRequest("Reload to see the latest application.");
    db.vendorApplications = db.vendorApplications.filter(a => a !== row);
    audit(db, { actor: "vendor", action: "vendor_withdrawn", entity: "vendor_application", entityId: row.id });
    return { ok: true };
  });
}

export function reviewApplication(id: string, input: { revision: number; decision: "approved" | "changes"; feedback: string }) {
  return mutate(db => {
    const row = db.vendorApplications.find(a => a.id === id);
    if (!row) throw new NotFound("Application not found.");
    if (row.revision !== input?.revision) throw new BadRequest("This application has changed. Refresh before reviewing it.");
    if (input.decision !== "approved" && input.decision !== "changes") throw new BadRequest("Choose a review decision.");
    if (input.decision === "approved" && row.status !== "pending") throw new BadRequest("Only a submitted profile can be published.");
    const feedback = typeof input.feedback === "string" ? input.feedback.trim() : "";
    if (input.decision === "changes" && (!feedback || feedback.length > 500)) throw new BadRequest("Explain what the vendor should change in up to 500 characters.");
    row.status = input.decision;
    row.feedback = row.status === "changes" ? feedback : "";
    row.revision++;
    audit(db, { actor: "admin", action: "vendor_" + input.decision, entity: "vendor_application", entityId: id });
    return { ok: true };
  });
}

export function partnerMatches(category: string, city: string | undefined, dates: string[], guests: number) {
  if (!city) return [];
  return readDB().vendorApplications.filter(({ status, profile: p }) =>
    status === "approved" && p.category === category && (p.city === city || p.areas.includes(city)) &&
    !dates.some(date => p.blockedDates.includes(date)) &&
    (!(category === "venue" || category === "caterer") || Number(p.capacity) >= guests)
  ).sort((a, b) => Number(b.profile.city === city) - Number(a.profile.city === city))
    .map(({ id, profile }) => {
      const { contact, email, pincode, blockedDates, ...listing } = profile;
      return { id, profile: listing };
    });
}
