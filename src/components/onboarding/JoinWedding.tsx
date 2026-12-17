"use client";

import { useState } from "react";
import { invitationPath } from "@/domain/portals";
import { Icon } from "../Icon";

export function JoinWedding() {
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  return <form className="rounded-2xl border border-line bg-paper p-5 sm:p-7" onSubmit={event => {
    event.preventDefault();
    const path = invitationPath(String(new FormData(event.currentTarget).get("invite")), window.location.origin);
    if (!path) return setError(true);
    setBusy(true);
    window.location.assign(path);
  }}>
    <Icon name="mail" size={24} className="text-maroon-700" />
    <h2 className="mt-3 font-serif text-2xl">Join a wedding</h2>
    <p className="mt-2 text-sm text-muted">Ask the couple for your personal link from Family and settings. It opens the wedding with the role they assigned you.</p>
    <label className="mt-5 block"><span className="label">Personal invitation link</span>
      <input name="invite" className="input" placeholder="Paste the link from the couple" required autoComplete="off" onChange={() => setError(false)} />
    </label>
    {error && <p className="mt-2 text-sm text-risk-600" role="alert">Paste the full invitation link for this site, including /join/.</p>}
    <button className="btn-primary mt-4" disabled={busy}>{busy ? "Opening…" : "Open invitation"} <Icon name="arrow" /></button>
  </form>;
}
