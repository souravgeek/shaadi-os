"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { Icon } from "../Icon";

export function ShortlistPartner({ weddingId, partnerId, saved }: { weddingId: string; partnerId: string; saved: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  async function add() {
    setBusy(true);
    setError("");
    try {
      await api(`/api/weddings/${weddingId}/listings`, "POST", { partnerId });
      router.refresh();
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  return <div>
    <button className="btn-primary" onClick={add} disabled={busy || saved}>
      <Icon name={saved ? "check" : "plus"} />{saved ? "Shortlisted" : busy ? "Adding…" : "Shortlist"}
    </button>
    {error && <p role="alert" className="text-sm text-risk-600">{error}</p>}
  </div>;
}
