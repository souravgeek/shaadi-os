import { allows } from "@/domain/permissions";
import { guard } from "@/server/access";
import { body, handle } from "@/server/http";
import { addTask } from "@/server/services";
import { readDB } from "@/server/store";
export const GET = handle(async (_req, p: { id: string }) => {
  const viewer = await guard(p.id);
  return readDB().tasks.filter(t => t.weddingId === p.id && (allows(viewer, "tasks.all") || (viewer.contactId && t.ownerContactId === viewer.contactId)));
});
export const POST = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "tasks.own");
  return addTask(p.id, await body<{ title: string; dueDate?: string; ownerContactId?: string }>(req), viewer);
});
