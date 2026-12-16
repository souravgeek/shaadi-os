import { NextResponse } from "next/server";
import { body, handle } from "@/server/http";
import { addMembership, currentUser, landingFor, signInWith, startSession, verifyOtp } from "@/server/auth";
import { claimDeviceWeddings } from "@/server/access";
export const POST = handle(async (req) => {
  const { phone, code, next } = await body<{ phone: string; code: string; next?: string }>(req);
  const r = verifyOtp(phone, code);
  // A wrong code is still saved (the attempt counts), so answer without throwing.
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  const user = signInWith({ phone: r.phone }, await currentUser());
  await claimDeviceWeddings(user.id, (m) => addMembership(user.id, m));
  await startSession(user);
  return { ok: true, redirect: landingFor(user, next) };
});
