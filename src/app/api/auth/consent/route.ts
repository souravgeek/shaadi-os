import { body, handle } from "@/server/http";
import { currentUser } from "@/server/auth";
import { BadRequest, Forbidden } from "@/server/errors";
import { mutate, nowISO, track } from "@/server/store";
// Consent screen at sign-up (Part B §16.3, §17.2): terms, privacy, 18+, optional product emails.
export const POST = handle(async (req) => {
  const me = await currentUser();
  if (!me) throw new Forbidden("Please sign in first.");
  const b = await body<{ name?: string; terms?: boolean; adult?: boolean; productEmails?: boolean; roleType?: "couple" | "family" | "planner" | "vendor" }>(req);
  if (!b.terms || !b.adult) throw new BadRequest("Please accept the terms and privacy policy, and confirm you are 18 or older.");
  mutate((db) => {
    const u = db.users.find((x) => x.id === me.id)!;
    Object.assign(u, { name: b.name?.trim() || u.name, consentAt: u.consentAt ?? nowISO(), productEmails: !!b.productEmails, roleType: b.roleType ?? u.roleType });
    track(db, "consent_given", { role: b.roleType ?? "", emails: !!b.productEmails });
  });
  const go = b.roleType === "vendor" ? "/vendor/onboarding" : b.roleType === "family" ? (me.memberships[0] ? `/w/${me.memberships[0].weddingId}` : "/account?family=1") : me.memberships[0] ? `/w/${me.memberships[0].weddingId}` : "/onboarding/new";
  return { ok: true, redirect: go };
});
