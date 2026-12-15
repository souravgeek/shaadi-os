import { body, handle } from "@/server/http";
import { updateTask } from "@/server/services";
export const PATCH = handle(async (req, p: { id: string }) => updateTask(p.id, await body(req)));
