"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { Icon } from "../Icon";

export function PasswordForm() {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <form className="space-y-4" onSubmit={async e => {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const { redirect } = await api<{ redirect: string }>("/api/auth/password", "POST", {
        username: data.get("username"), password: data.get("password"), register,
      });
      window.location.replace(redirect);
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }}>
    <label className="block"><span className="label">Username</span>
      <input name="username" className="input" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={40} />
    </label>
    <label className="block"><span className="label">Password</span>
      <input key={String(register)} name="password" type="password" className="input" required minLength={register ? 12 : 1} maxLength={128} autoComplete={register ? "new-password" : "current-password"} />
    </label>
    {register && <p className="text-sm text-muted">Use at least 12 characters. Save your login in a password manager. Password recovery is unavailable.</p>}
    {error && <p role="alert" className="text-sm text-risk-600">{error}</p>}
    <button className="btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : register ? "Create account" : "Sign in"} <Icon name="arrow" /></button>
    <button type="button" className="w-full text-sm text-maroon-700 underline" disabled={busy} onClick={() => { setRegister(!register); setError(""); }}>
      {register ? "Already registered? Sign in" : "New here? Create an account"}
    </button>
  </form>;
}

export function TrialBar({ label, href }: { label: string; href: string }) {
  return <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-maroon-700 px-3 py-2 text-sm text-ivory">
    <a href={href} className="underline">{label} · Sample data</a>
    <form action="/api/auth/exit-test" method="post"><button className="font-semibold underline">Sign out</button></form>
  </div>;
}
