import { NextResponse } from "next/server";

export function POST(req: Request) {
  const response = NextResponse.redirect(new URL("/signin", req.url), 303);
  response.cookies.delete("trial");
  return response;
}
