import { body, handle } from "@/server/http";
import { createWedding, listWeddings } from "@/server/services";
export const GET = handle(() => listWeddings());
export const POST = handle(async (req) => createWedding(await body(req)));
