import { guard } from "@/server/access";
import { handle } from "@/server/http";
import { exportWedding } from "@/server/services";
export const GET = handle(async (_req, p: { id: string }) => {
  await guard(p.id, "settings");
  return new Response(JSON.stringify(exportWedding(p.id), null, 2), { headers: { "content-type": "application/json", "content-disposition": `attachment; filename="wedding-${p.id}.json"` } });
});
