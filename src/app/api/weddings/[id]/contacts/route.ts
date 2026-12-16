import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { replaceContacts } from "@/server/services";
export const PUT = handle(async (req, p: { id: string }) => {
  await guard(p.id, "settings");
  const b = await body<{ contacts: []; routing?: [] }>(req);
  return replaceContacts(p.id, b.contacts, b.routing ?? []);
});
