import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { addMembership, currentUser, googleIdentity, landingFor, signInWith, startSession, stateCookie } from "@/server/auth";
import { claimDeviceWeddings } from "@/server/access";
import { transaction } from "@/server/store";
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const state = stateCookie.read(jar.get(stateCookie.name)?.value);
  jar.delete(stateCookie.name);
  const fail = (code: string) => NextResponse.redirect(`${url.origin}/signin?error=${code}`);
  if (!state || state !== url.searchParams.get("state") || !url.searchParams.get("code")) return fail("google_state");
  try {
    const id = await googleIdentity(url.origin, url.searchParams.get("code")!);
    const target = await transaction(async () => {
      const user = signInWith(id, await currentUser());
      await claimDeviceWeddings(user.id, (m) => addMembership(user.id, m));
      await startSession(user);
      return landingFor(user, decodeURIComponent(state.split("|")[1] ?? ""));
    });
    return NextResponse.redirect(`${url.origin}${target}`);
  } catch (e) {
    console.error("Google sign-in failed:", (e as Error).message);
    return fail("google_failed");
  }
}
