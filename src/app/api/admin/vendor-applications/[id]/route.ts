import { isRealAdmin } from "@/server/access";
import { Forbidden } from "@/server/errors";
import { body, handle } from "@/server/http";
import { reviewApplication } from "@/server/vendorApplications";

export const POST = handle(async (req, { id }: { id: string }) => {
  if (!(await isRealAdmin())) throw new Forbidden("Only a signed-in administrator can review applications.");
  return reviewApplication(id, await body<Parameters<typeof reviewApplication>[1]>(req));
});
