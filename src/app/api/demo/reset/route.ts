import { handle } from "@/server/http";
import { resetDB } from "@/server/store";
export const POST = handle(() => (resetDB(), { ok: true }));
