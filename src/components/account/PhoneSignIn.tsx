"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

/** Phone number → six-digit code, with a resend timer. Used for sign-in and for linking a phone. */
export function PhoneSignIn({ next, enabled, label = "Continue with phone", onDone }: { next?: string; enabled: boolean; label?: string; onDone?: () => void }) {
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  const [dev, setDev] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  const send = async () => {
    setErr("");
    setBusy(true);
    try {
      const r = await api<{ resendIn: number; devCode?: string }>("/api/auth/otp/start", "POST", { phone });
      setSent(true);
      setWait(r.resendIn);
      setDev(r.devCode ?? "");
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  };
  if (!enabled) return <p className="rounded-[6px] border border-dashed border-line p-3 text-sm text-muted">Phone sign-in will be switched on once SMS is set up. Use Google for now.</p>;
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!sent) return send();
        setErr("");
        setBusy(true);
        try {
          const r = await api<{ redirect: string }>("/api/auth/otp/verify", "POST", { phone, code, next });
          if (onDone) onDone();
          else window.location.href = r.redirect;
        } catch (x) {
          setErr((x as Error).message);
        }
        setBusy(false);
      }}
    >
      <label className="block">
        <span className="label">Mobile number</span>
        <input className="input" inputMode="tel" autoComplete="tel" placeholder="98100 00000" value={phone} disabled={sent} onChange={(e) => setPhone(e.target.value)} required />
      </label>
      {sent && (
        <label className="block">
          <span className="label">Six-digit code sent by SMS</span>
          <input className="input tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus required />
          {dev && <span className="mt-1 block text-xs text-warn-600">Development mode, no SMS sent. Code: {dev}</span>}
        </label>
      )}
      {err && <p role="alert" className="text-sm text-risk-600">{err}</p>}
      <button className="btn-primary w-full" disabled={busy || (sent && code.length !== 6)}>{busy ? "Please wait…" : sent ? "Verify and continue" : label}</button>
      {sent && (
        <div className="flex justify-between text-sm">
          <button type="button" className="text-muted underline" onClick={() => { setSent(false); setCode(""); }}>Change number</button>
          <button type="button" className="text-maroon-700 disabled:text-muted" disabled={wait > 0 || busy} onClick={send}>{wait > 0 ? `Resend in ${wait}s` : "Resend code"}</button>
        </div>
      )}
    </form>
  );
}
