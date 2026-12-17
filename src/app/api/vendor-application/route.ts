import { rateLimit } from "@/server/community";
import { body, handle } from "@/server/http";
import { submitApplication, vendorAccess, withdrawApplication } from "@/server/vendorApplications";

export const POST = handle(async req => {
  rateLimit("vendor-application:" + (req.headers.get("x-forwarded-for") || "local"), 15, 3600000);
  const owner = await vendorAccess(true);
  return submitApplication(owner!, await body<Parameters<typeof submitApplication>[1]>(req));
});

export const DELETE = handle(async req =>
  withdrawApplication(await vendorAccess(), (await body<{ revision: number }>(req)).revision));
