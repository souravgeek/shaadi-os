import { handle } from "@/server/http";
import { publicIdeas } from "@/server/community";
export const GET = handle(() => publicIdeas());
