import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { authConfig, googleAuthUrl, stateCookie } from "@/server/auth";
import { loadDB } from "@/server/store";
export async function GET(req: Request) {
  await loadDB();
  const url = new URL(req.url);
  if (!authConfig().google) return NextResponse.redirect(`${url.origin}/signin?error=google_off`);
  const next = url.searchParams.get("next") ?? "";
  const state = `${crypto.randomBytes(12).toString("base64url")}|${encodeURIComponent(next)}`;
  (await cookies()).set(stateCookie.name, stateCookie.sign(state), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 });
  return NextResponse.redirect(googleAuthUrl(url.origin, state));
}
