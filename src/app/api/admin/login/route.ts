import { cookies } from "next/headers";
import { BadRequest } from "@/server/errors";
import { body, handle } from "@/server/http";
import { rateLimit } from "@/server/community";
export const POST = handle(async (req) => {
  rateLimit(`admin:${req.headers.get("x-forwarded-for") ?? "local"}`, 5, 60_000);
  const { key } = await body<{ key: string }>(req);
  if (!process.env.ADMIN_KEY || key !== process.env.ADMIN_KEY) throw new BadRequest("That key is not right.");
  (await cookies()).set("adm", key, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 12 });
  return { ok: true };
});
export const DELETE = handle(async () => {
  (await cookies()).delete("adm");
  return { ok: true };
});
