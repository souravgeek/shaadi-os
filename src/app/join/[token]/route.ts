import { NextResponse } from "next/server";
import { rememberKey, sha256 } from "@/server/access";
import { markJoined } from "@/server/services";
import { addMembership, currentUser } from "@/server/auth";
import { loadDB, readDB, transaction } from "@/server/store";

/** Family member opens their invite link: this device remembers their key, then the workspace opens. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const [weddingId, contactId, key] = token.split(".");
  await loadDB();
  const c = readDB().contacts.find((x) => x.id === contactId && x.weddingId === weddingId);
  const origin = new URL(req.url).origin;
  if (!c?.inviteKeyHash || !key || sha256(key) !== c.inviteKeyHash)
    return new NextResponse(`<!doctype html><meta name="viewport" content="width=device-width"><title>Invite link not valid</title><body style="font-family:system-ui;max-width:28rem;margin:4rem auto;padding:0 1rem;color:#1e1a17;background:#faf6ef"><h1>This invite link doesn't work</h1><p>It may have been replaced by a newer link. Ask the couple to send you a fresh one.</p><p><a href="${origin}/">Go to the home page</a></p>`, { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
  await rememberKey(weddingId, `m.${contactId}.${key}`);
  await transaction(async () => {
    markJoined(weddingId, contactId);
    const user = await currentUser();
    if (user) addMembership(user.id, { weddingId, kind: "member", contactId });
  });
  return NextResponse.redirect(`${origin}/w/${weddingId}?welcome=1`);
}
