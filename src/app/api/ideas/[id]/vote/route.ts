import { handle } from "@/server/http";
import { rateLimit, voteIdea } from "@/server/community";
export const POST = handle((req, p: { id: string }) => {
  rateLimit(`vote:${p.id}:${req.headers.get("x-forwarded-for") ?? "local"}`, 1, 24 * 3_600_000);
  return voteIdea(p.id);
});
