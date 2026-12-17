import { startAdminSession } from "@/server/access";
import { cookies } from "next/headers";
import { BadRequest } from "@/server/errors";
import { body, handle } from "@/server/http";
import { rateLimit } from "@/server/community";
export const POST = handle(async (req) => {
  rateLimit(`admin:${req.headers.get("x-forwarded-for") ?? "local"}`, 5, 60_000);
  const { key } = await body<{ key: string }>(req);
  if (!(await startAdminSession(key))) throw new BadRequest("That key is not right.");
  return { ok: true };
});
export const DELETE = handle(async () => {
  (await cookies()).delete("adm");
  return { ok: true };
});
