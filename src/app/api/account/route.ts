import { cookies } from "next/headers";
import { body, handle } from "@/server/http";
import { currentUser, endSession } from "@/server/auth";
import { Forbidden } from "@/server/errors";
import { deleteWedding, exportWedding } from "@/server/services";
import { myApplication } from "@/server/vendorApplications";
import { mutate, readDB, track } from "@/server/store";
const me = async () => {
  const u = await currentUser();
  if (!u) throw new Forbidden("Please sign in first.");
  return u;
};
export const PATCH = handle(async (req) => {
  const u = await me();
  const b = await body<{ name?: string; language?: string; productEmails?: boolean }>(req);
  return mutate((db) => {
    const x = db.users.find((y) => y.id === u.id)!;
    if (b.name !== undefined) x.name = b.name.trim().slice(0, 80);
    if (b.language) x.language = b.language === "hi" ? "hi" : "en";
    if (b.productEmails !== undefined) x.productEmails = b.productEmails;
    return { ok: true };
  });
});
// Export my data: the account plus every wedding it owns.
export const GET = handle(async () => {
  const u = await me();
  const out = { vendorApplication: myApplication({ userId: u.id }), account: { ...u }, weddings: u.memberships.filter((m) => m.kind === "owner" && readDB().weddings.some((w) => w.id === m.weddingId)).map((m) => exportWedding(m.weddingId)) };
  return new Response(JSON.stringify(out, null, 2), { headers: { "content-type": "application/json", "content-disposition": 'attachment; filename="my-taiyaari-data.json"' } });
});
// Delete my account: weddings I'm the only owner of go too (with every guest record).
export const DELETE = handle(async () => {
  const u = await me();
  const db = readDB();
  for (const m of u.memberships.filter((x) => x.kind === "owner")) {
    const coOwners = db.users.filter((x) => x.id !== u.id && x.memberships.some((y) => y.weddingId === m.weddingId && y.kind === "owner"));
    const w = db.weddings.find((x) => x.id === m.weddingId);
    if (w && !w.isDemo && !coOwners.length) deleteWedding(m.weddingId);
  }
  mutate((d) => {
    d.vendorApplications = d.vendorApplications.filter(a => a.userId !== u.id);
    d.passwords = d.passwords?.filter(p => p.userId !== u.id);
    d.users = d.users.filter((x) => x.id !== u.id);
    track(d, "account_deleted", {});
  });
  await endSession(false);
  (await cookies()).delete("wk");
  return { ok: true };
});
