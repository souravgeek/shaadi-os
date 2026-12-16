import { cookies } from "next/headers";
import { body, handle } from "@/server/http";
import { rateLimit, submitFeedback } from "@/server/community";
import type { FeedbackItem } from "@/domain/types";
export const POST = handle(async (req) => {
  rateLimit(`fb:${req.headers.get("x-forwarded-for") ?? "local"}`, 5, 10 * 60_000);
  const b = await body<Partial<FeedbackItem> & { route?: string; weddingId?: string; website?: string }>(req);
  if (b.website) return { id: "ok" }; // honeypot: bots fill hidden fields
  const lang = (await cookies()).get("lang")?.value;
  return submitFeedback(b, { route: b.route, lang, weddingId: b.weddingId?.startsWith("wed_") ? b.weddingId : undefined });
});
