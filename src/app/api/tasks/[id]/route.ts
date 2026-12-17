import { guard } from "@/server/access";
import { NotFound } from "@/server/errors";
import { body, handle } from "@/server/http";
import { updateTask } from "@/server/services";
import { readDB } from "@/server/store";
export const PATCH = handle(async (req, p: { id: string }) => {
  const t = readDB().tasks.find((x) => x.id === p.id);
  if (!t) throw new NotFound("Task not found");
  const viewer = await guard(t.weddingId, "tasks.own");
  if (viewer.readOnly) throw new NotFound("Task not found");
  return updateTask(p.id, await body(req), viewer);
});
