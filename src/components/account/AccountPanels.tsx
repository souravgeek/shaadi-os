"use client";

import { useState } from "react";
import { api } from "@/lib/api";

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
