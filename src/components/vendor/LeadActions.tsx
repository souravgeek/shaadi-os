"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { LeadStatus } from "@/domain/types";
import { api } from "@/lib/api";

const NEXT: Partial<Record<LeadStatus, { to: LeadStatus; label: string }[]>> = {
  sent: [{ to: "seen", label: "Accept lead" }],
  seen: [{ to: "called", label: "📞 Call (masked number)" }],
  called: [{ to: "site_visit", label: "Propose a site visit" }],
  quote_shared: [{ to: "site_visit", label: "Schedule a site visit" }, { to: "shortlisted", label: "Mark shortlisted" }],
  site_visit: [{ to: "shortlisted", label: "Mark shortlisted" }],
};

export function LeadActions({ leadId, status }: { leadId: string; status: LeadStatus }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const go = async (to: LeadStatus) => {
    setBusy(true);
    await api(`/api/leads/${leadId}/status`, "POST", { to, by: "vendor" });
    setBusy(false);
    router.refresh();
  };
  const opts = NEXT[status] ?? [];
  if (status === "booked" || status === "lost") return null;
  return (
    <div className="flex flex-col items-stretch gap-1.5">
      {opts.map((o, i) => (
        <button key={o.to} disabled={busy} className={i === 0 ? "btn-primary px-3 py-1.5 text-xs" : "btn-secondary px-3 py-1.5 text-xs"} onClick={() => go(o.to)}>
          {o.label}
        </button>
      ))}
      <button disabled={busy} className="btn-ghost px-3 py-1 text-xs text-muted" onClick={() => confirm("Mark this lead as lost?") && go("lost")}>
        Mark lost
      </button>
    </div>
  );
}
