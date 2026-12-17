import { isTrialTransaction } from "@/server/store";
import { testAccount } from "@/server/testAccounts";
import { isRealAdmin } from "@/server/access";
import { Forbidden } from "@/server/errors";
import { body, handle } from "@/server/http";
import { rolePolicy, saveRolePolicy } from "@/server/rolePolicy";

async function requireAdmin(req: Request) {
  const trial = isTrialTransaction();
  if (req.method === "PUT" && trial !== (req.headers.get("x-sample-policy") === "1"))
    throw new Forbidden("Session changed. Reload the permissions page.");
  if (trial && (await testAccount())?.portal === null) return;
  if (!(await isRealAdmin())) throw new Forbidden("Sign in as an administrator to manage permissions.");
}

export const GET = handle(async req => {
  await requireAdmin(req);
  return rolePolicy();
});

export const PUT = handle(async req => {
  await requireAdmin(req);
  if (!req.headers.get("content-type")?.startsWith("application/json")) throw new Forbidden("Expected a JSON request.");
  return saveRolePolicy(await body(req));
});
