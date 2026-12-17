import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { setSuggestionState } from "@/server/services";
export const POST = handle(async (req, p: { id: string; key: string }) => {
  await guard(p.id, "tasks.own");
  return setSuggestionState(p.id, decodeURIComponent(p.key), (await body<{ action: "dismiss" | "snooze" }>(req)).action);
});
