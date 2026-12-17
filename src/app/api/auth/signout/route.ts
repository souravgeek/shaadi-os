import { cookies } from "next/headers";
import { body, handle } from "@/server/http";
import { endSession } from "@/server/auth";
export const POST = handle(async (req) => {
  const { everywhere } = await body<{ everywhere?: boolean }>(req);
  const jar = await cookies();
  if (jar.has("trial")) jar.delete("trial");
  else {
    await endSession(!!everywhere);
    jar.delete("wk");
    jar.delete("portal");
  }
  return { ok: true };
});
