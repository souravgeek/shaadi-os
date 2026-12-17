import { configBundle } from "@/server/services";

// All options come from checked-in configuration, independent of wedding data.
export function GET() {
  return Response.json(configBundle());
}
