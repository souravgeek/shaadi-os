import { handle } from "@/server/http";
import { finishOnboarding } from "@/server/services";
export const POST = handle((_req, p: { id: string }) => finishOnboarding(p.id));
