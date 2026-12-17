import { body, handle } from "@/server/http";
import { currentUser } from "@/server/auth";
import { BadRequest, Forbidden } from "@/server/errors";
import { mutate, nowISO, readDB, track } from "@/server/store";
// Consent screen at sign-up (Part B §16.3, §17.2): terms, privacy, 18+, optional product emails.
export const POST = handle(async (req) => {
  const me = await currentUser();
  if (!me) throw new Forbidden("Please sign in first.");
  const b = await body<{ name?: string; terms?: boolean; adult?: boolean; productEmails?: boolean; roleType?: "couple" | "family" | "planner" | "vendor" }>(req);
  if (!b || !["couple", "planner", "family", "vendor"].includes(b.roleType ?? "")) throw new BadRequest("Choose how you’re involved.");
  if (b.name !== undefined && (typeof b.name !== "string" || b.name.length > 80)) throw new BadRequest("Check your name.");
  if (b.terms !== true || b.adult !== true) throw new BadRequest("Please accept the terms and privacy policy, and confirm you are 18 or older.");
  mutate((db) => {
    const u = db.users.find((x) => x.id === me.id)!;
    Object.assign(u, { name: b.name?.trim() || u.name, consentAt: u.consentAt ?? nowISO(), productEmails: !!b.productEmails, roleType: b.roleType ?? u.roleType });
    track(db, "consent_given", { role: b.roleType ?? "", emails: !!b.productEmails });
  });
  const plan = me.memberships.find(m => readDB().weddings.some(w => w.id === m.weddingId));
  const go = b.roleType === "vendor" ? "/vendor/onboarding" : plan ? `/w/${plan.weddingId}` : b.roleType === "family" ? "/account?family=1" : "/onboarding/new";
  return { ok: true, redirect: go };
});
