import { selectedPortal } from "@/server/portal";
import { portalActions } from "@/domain/portals";
import { Forbidden } from "@/server/errors";
import { rateLimit } from "@/server/community";
import { body, handle } from "@/server/http";
import { submitApplication, vendorAccess, withdrawApplication } from "@/server/vendorApplications";

async function requireVendorPortal() {
  const role = await selectedPortal();
  if (role && !portalActions(role).vendorApplication) throw new Forbidden("Switch to the vendor portal first.");
}

export const POST = handle(async req => {
  await requireVendorPortal();
  rateLimit("vendor-application:" + (req.headers.get("x-forwarded-for") || "local"), 15, 3600000);
  const owner = await vendorAccess(true);
  return submitApplication(owner!, await body<Parameters<typeof submitApplication>[1]>(req));
});

export const DELETE = handle(async req => {
  await requireVendorPortal();
  return withdrawApplication(await vendorAccess(), (await body<{ revision: number }>(req)).revision);
});
