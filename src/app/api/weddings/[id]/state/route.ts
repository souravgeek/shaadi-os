import { handle } from "@/server/http";
import { weddingState } from "@/server/services";
// Also the get_wedding_state tool for the AI orchestrator.
export const GET = handle((_req, p: { id: string }) => weddingState(p.id));
