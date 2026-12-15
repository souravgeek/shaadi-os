import { handle } from "@/server/http";
import { configBundle } from "@/server/services";
export const GET = handle(() => configBundle());
