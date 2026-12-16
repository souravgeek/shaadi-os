"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { cx } from "@/lib/format";

const WHO: [string, string, string][] = [
  ["couple", "We're getting married", "Start your plan"],
  ["family", "I'm helping a family member", "Join their plan with your invite link"],
  ["planner", "I'm a wedding planner", "Plan for a couple"],
  ["vendor", "I'm a vendor", "See the vendor portal"],
];

export function Welcome({ initialName, done }: { initialName: string; done: boolean }) {
  const [name, setName] = useState(initialName);
  const [terms, setTerms] = useState(done);
  const [adult, setAdult] = useState(done);
  const [emails, setEmails] = useState(false);
  const [who, setWho] = useState("couple");
  const [err, setErr] = useState("");
  return (
    <form className="mt-8 space-y-5" onSubmit={async (e) => {
      e.preventDefault();
      setErr("");
      try {
        const r = await api<{ redirect: string }>("/api/auth/consent", "POST", { name, terms, adult, productEmails: emails, roleType: who });
        window.location.href = r.redirect;
      } catch (x) {
        setErr((x as Error).message);
      }
    }}>
      <label className="block"><span className="label">Your name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
      <fieldset>
        <legend className="label">What brings you here?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {WHO.map(([k, l, d]) => (
            <button type="button" key={k} aria-pressed={who === k} onClick={() => setWho(k)} className={cx("rounded-[10px] border p-3 text-left", who === k ? "border-ink bg-paper" : "border-line")}>
              <div className="font-medium">{l}</div><div className="text-xs text-muted">{d}</div>
            </button>
          ))}
        </div>
      </fieldset>
      <div className="space-y-2 text-sm">
        <label className="flex gap-2"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} /> <span>I agree to the <a className="underline" href="/privacy" target="_blank">terms and privacy policy</a>.</span></label>
        <label className="flex gap-2"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} /> I am 18 or older.</label>
        <label className="flex gap-2"><input type="checkbox" checked={emails} onChange={(e) => setEmails(e.target.checked)} /> Send me occasional product updates (optional).</label>
      </div>
      {err && <p role="alert" className="text-sm text-risk-600">{err}</p>}
      <button className="btn-primary w-full">Continue</button>
    </form>
  );
}

export function AccountActions({ name, productEmails }: { name: string; productEmails: boolean }) {
  const [n, setN] = useState(name);
  const [msg, setMsg] = useState("");
  const out = async (everywhere: boolean) => {
    await api("/api/auth/signout", "POST", { everywhere });
    window.location.href = "/";
  };
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl">Profile</h2>
        <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); await api("/api/account", "PATCH", { name: n }); setMsg("Saved"); }}>
          <input className="input" value={n} onChange={(e) => setN(e.target.value)} aria-label="Your name" />
          <button className="btn-secondary">Save</button>
        </form>
        <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" defaultChecked={productEmails} onChange={(e) => api("/api/account", "PATCH", { productEmails: e.target.checked }).then(() => setMsg("Saved"))} /> Product update emails</label>
        {msg && <p role="status" className="mt-1 text-xs text-muted">{msg}</p>}
      </div>
      <div>
        <h2 className="font-serif text-2xl">Sessions</h2>
        <div className="mt-3 flex flex-wrap gap-2"><button className="btn-secondary" onClick={() => out(false)}>Sign out</button><button className="btn-ghost" onClick={() => out(true)}>Sign out on every device</button></div>
      </div>
      <div>
        <h2 className="font-serif text-2xl">Your data</h2>
        <p className="mt-1 text-sm text-muted">Download everything, or delete your account. Deleting removes weddings you alone own, with every guest record. Weddings shared with another owner stay with them.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a className="btn-secondary" href="/api/account">Export my data</a>
          <button className="btn-ghost text-risk-600" onClick={async () => { if (prompt('Type "delete" to delete your account permanently') !== "delete") return; await api("/api/account", "DELETE"); window.location.href = "/"; }}>Delete my account</button>
        </div>
      </div>
    </div>
  );
}
