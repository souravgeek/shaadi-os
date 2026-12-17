import { timingSafeEqual } from "node:crypto";
import { runScheduledTests } from "@/server/communications";

export async function POST(req: Request) {
  const key = process.env.COMMUNICATIONS_CRON_SECRET;
  const auth = Buffer.from(req.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + key);
  if (!key || auth.length !== expected.length || !timingSafeEqual(auth, expected))
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  const simulated = await runScheduledTests();
  return Response.json({ simulated });
}
