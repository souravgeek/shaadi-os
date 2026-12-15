import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { LeadError } from "@/domain/leads";
import { PaymentError } from "@/domain/payments";
import type { ActorRole } from "@/domain/types";
import { BadRequest, NotFound } from "./services";

export type Ctx<P extends Record<string, string> = { id: string }> = { params: Promise<P> };

/** Wrap a handler: JSON in/out, domain errors mapped to HTTP status codes. */
export function handle<P extends Record<string, string>>(fn: (req: Request, params: P) => unknown | Promise<unknown>) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      const params = ctx?.params ? await ctx.params : ({} as P);
      const out = await fn(req, params);
      return out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
    } catch (e) {
      const err = e as Error;
      const status =
        e instanceof NotFound ? 404
        : e instanceof PaymentError ? (err as PaymentError).code === "illegal_transition" ? 409 : (err as PaymentError).code === "missing_method" ? 400 : 403
        : e instanceof LeadError ? (err as LeadError).code === "no_consent" ? 422 : 409
        : e instanceof BadRequest || e instanceof SyntaxError ? 400
        : 500;
      if (status === 500) console.error(e);
      return NextResponse.json({ error: err.message }, { status });
    }
  };
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  const text = await req.text();
  return (text ? JSON.parse(text) : {}) as T;
}

export const ROLES: ActorRole[] = ["owner", "primary_contact", "family", "vendor", "admin"];

/** Demo-mode role (assumption A4): from the role switcher cookie. Production: from the session token. */
export async function currentRole(): Promise<ActorRole> {
  const c = (await cookies()).get("role")?.value as ActorRole | undefined;
  return c && ROLES.includes(c) ? c : "owner";
}

export function qs(req: Request) {
  return new URL(req.url).searchParams;
}
