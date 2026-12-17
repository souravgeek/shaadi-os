import { NextResponse } from "next/server";
import { LeadError } from "@/domain/leads";
import { PaymentError } from "@/domain/payments";
import { applyClock } from "./access";
import { BadRequest, Forbidden, NotFound } from "./errors";
import { StoreUnavailable, transaction } from "./store";

const SECRET_KEYS = new Set(["ownerKeyHash", "inviteKeyHash", "secret"]);

export type Ctx<P extends Record<string, string> = { id: string }> = { params: Promise<P> };

/**
 * Wrap a route handler: JSON in/out, one database transaction per request (replayed on a write
 * conflict), and domain errors mapped to HTTP status codes with a message the UI can show.
 */
export function handle<P extends Record<string, string>>(fn: (req: Request, params: P) => unknown | Promise<unknown>) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      const params = ctx?.params ? await ctx.params : ({} as P);
      const text = req.method === "GET" || req.method === "HEAD" ? "" : await req.text();
      const weddingId = (params as Record<string, string>).id;
      await applyClock(weddingId?.startsWith("wed_") ? weddingId : undefined);
      const out = await transaction(() => fn(new Request(req.url, { method: req.method, headers: req.headers, body: text || undefined }), params));
      // Never send key hashes or secrets to the browser, whatever a handler returns.
      return out instanceof Response ? out : new NextResponse(JSON.stringify(out ?? { ok: true }, (k, v) => (SECRET_KEYS.has(k) ? undefined : v)), { headers: { "content-type": "application/json" } });
    } catch (e) {
      const err = e as Error;
      const status =
        e instanceof StoreUnavailable ? 503
        : e instanceof NotFound ? 404
        : e instanceof Forbidden ? 403
        : e instanceof PaymentError ? (err as PaymentError).code === "illegal_transition" ? 409 : (err as PaymentError).code === "missing_method" ? 400 : 403
        : e instanceof LeadError ? (err as LeadError).code === "no_consent" ? 422 : 409
        : e instanceof BadRequest || e instanceof SyntaxError ? 400
        : 500;
      if (status === 500) console.error(e);
      return NextResponse.json({ error: status === 500 ? "Something went wrong on our side. Your answers are safe; please try again." : err.message }, { status });
    }
  };
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  const text = await req.text();
  return (text ? JSON.parse(text) : {}) as T;
}

export function qs(req: Request) {
  return new URL(req.url).searchParams;
}
