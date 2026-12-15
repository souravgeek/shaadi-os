import { body, handle } from "@/server/http";
import { acceptQuote } from "@/server/services";
import type { Side } from "@/domain/types";
export const POST = handle(async (req, p: { id: string }) => acceptQuote(p.id, (await body<{ paidBySide?: Side }>(req)).paidBySide));
