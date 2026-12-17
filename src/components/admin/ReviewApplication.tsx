"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

export function ReviewApplication({ id, revision, pending }: { id: string; revision: number; pending: boolean }) {
  const router = useRouter();
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function review(decision: "approved" | "changes") {
    if (decision === "approved" && !confirm("Publish this listing and its business mobile to matching wedding plans?")) return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/admin/vendor-applications/${id}`, "POST", { revision, decision, feedback });
      router.refresh();
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }
  return <div className="space-y-3">
    <label className="block"><span className="label">Feedback for the applicant</span>
      <textarea value={feedback} onChange={e => setFeedback(e.target.value)} rows={3} maxLength={500} className="input" placeholder="What should they correct before publication?" />
    </label>
    <div className="flex flex-wrap gap-2">
      {pending && <button disabled={busy} className="btn-primary" onClick={() => review("approved")}>Approve and publish</button>}
      <button className="btn-secondary" disabled={busy || !feedback.trim()} onClick={() => review("changes")}>{pending ? "Request changes" : "Unpublish and request changes"}</button>
    </div>
    {error && <p role="alert" className="text-sm text-risk-600">{error}</p>}
  </div>;
}
