import { isRealAdmin } from "@/server/access";
import { Forbidden } from "@/server/errors";
import { body, handle } from "@/server/http";
import { rolePolicy, saveRolePolicy } from "@/server/rolePolicy";

async function requireAdmin() {
  if (!(await isRealAdmin())) throw new Forbidden("Sign in as an administrator to manage permissions.");
}

export const GET = handle(async () => {
  await requireAdmin();
  return rolePolicy();
});

export const PUT = handle(async req => {
  await requireAdmin();
  if (!req.headers.get("content-type")?.startsWith("application/json")) throw new Forbidden("Expected a JSON request.");
  return saveRolePolicy(await body(req));
});
