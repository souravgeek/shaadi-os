import { body, handle } from "@/server/http";
import { endSession } from "@/server/auth";
export const POST = handle(async (req) => {
  const { everywhere } = await body<{ everywhere?: boolean }>(req);
  await endSession(!!everywhere);
  return { ok: true };
});
