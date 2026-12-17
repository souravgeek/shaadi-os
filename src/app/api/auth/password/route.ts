import { cookies } from "next/headers";
import { portals } from "@/domain/portals";
import { claimDeviceWeddings } from "@/server/access";
import { addMembership, currentUser, landingFor, startSession } from "@/server/auth";
import { rateLimit } from "@/server/community";
import { BadRequest, Forbidden } from "@/server/errors";
import { body, handle } from "@/server/http";
import { passwordUser } from "@/server/password";
import { identities, startTest, testAccount, testLogin } from "@/server/testAccounts";

export const POST = handle(async req => {
  if (!req.headers.get("content-type")?.startsWith("application/json") || req.headers.get("sec-fetch-site") === "cross-site")
    throw new Forbidden("Sign in from this website.");
  rateLimit("password:" + (req.headers.get("x-forwarded-for") ?? "local"), 20, 60_000);
  if (await currentUser() || await testAccount()) throw new BadRequest("Sign out before changing accounts.");
  const input = await body<{ username: string; password: string; register?: boolean }>(req);
  if (typeof input?.username !== "string" || typeof input.password !== "string" || input.password.length > 128)
    throw new BadRequest("Enter a username and password.");
  const name = input.username.trim().toLowerCase();
  if (name.startsWith("test.")) {
    const login = testLogin(name, input.password);
    if (input.register || !login) throw new BadRequest("Check your test username and password.");
    await startTest(login);
    const role = identities[login].portal;
    return { redirect: role ? portals[role] : "/admin" };
  }
  const user = await passwordUser(name, input.password, input.register === true);
  await claimDeviceWeddings(user.id, m => addMembership(user.id, m));
  await startSession(user);
  (await cookies()).delete("portal");
  return { redirect: landingFor(user) };
});
