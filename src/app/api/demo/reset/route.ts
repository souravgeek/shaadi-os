import { handle } from "@/server/http";
import { mutate, refreshDemo } from "@/server/store";
// Restores the shared sample weddings only. Real weddings are never touched.
export const POST = handle(() => (mutate((db) => refreshDemo(db)), { ok: true }));
