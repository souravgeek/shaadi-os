import { body, handle } from "@/server/http";
import { askAssistant, type ChatTurn } from "@/server/assistant";
export const POST = handle(async (req, p: { id: string }) => askAssistant(p.id, (await body<{ history: ChatTurn[] }>(req)).history ?? []));
