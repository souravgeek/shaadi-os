import { guard, newKey, sha256 } from "@/server/access";
import { handle } from "@/server/http";
import { setMemberInvite } from "@/server/services";
// Creates (or replaces) a family member's personal link. Only the hash is stored.
export const POST = handle(async (req, p: { id: string; contactId: string }) => {
  const viewer = await guard(p.id, "settings");
  const key = newKey();
  const c = setMemberInvite(p.id, p.contactId, sha256(key), viewer);
  const origin = new URL(req.url).origin;
  return { link: `${origin}/join/${p.id}.${c.id}.${key}`, name: c.name };
});
