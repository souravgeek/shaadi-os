import { body, handle } from "@/server/http";
import { addTask, weddingState } from "@/server/services";
export const GET = handle((_req, p: { id: string }) => weddingState(p.id).tasks);
export const POST = handle(async (req, p: { id: string }) => addTask(p.id, await body<{ title: string }>(req)));
