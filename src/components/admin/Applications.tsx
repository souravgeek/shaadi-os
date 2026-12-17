import { cityLabel, categoryById } from "@/domain/config";
import { maskPhone } from "@/domain/leads";
import { statusLabel } from "@/domain/vendorApplication";
import { fmtDate } from "@/lib/format";
import { readDB } from "@/server/store";
import { ProfileCard } from "../vendor/ProfileCard";
import { ReviewApplication } from "./ReviewApplication";

export function Applications() {
  const rows = [...readDB().vendorApplications].sort((a,b) => Number(b.status === "pending") - Number(a.status === "pending") || b.submittedAt.localeCompare(a.submittedAt));
  return <section className="space-y-3 border-b border-line pb-6">
    <h2 className="font-serif text-2xl">Vendor applications · {rows.filter(r => r.status === "pending").length} pending</h2>
    <p className="text-sm text-muted">Check business ownership, portfolio, public phone and terms with the applicant before publishing. Approval lists the business in matching plans. It grants no access to wedding data.</p>
    {rows.map(({ id, profile, status, submittedAt, revision, feedback }) => (
      <details key={id + revision} className="card text-sm [overflow-wrap:anywhere]">
        <summary><strong>{profile.business}</strong> · {categoryById(profile.category)?.singular} · {cityLabel(profile.city)} · {statusLabel[status]}</summary>
        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
          <ProfileCard profile={{ ...profile, phone: maskPhone(profile.phone) }} />
          <div className="space-y-4">
            <p>Submitted {fmtDate(submittedAt)} · Revision {revision}</p>
            <p>{profile.contact} · {profile.email}<br />Pincode {profile.pincode}</p>
            <p>Unavailable dates · {profile.blockedDates.map(d => fmtDate(d)).join(", ") || "None"}</p>
            {status === "changes" ? <p className="rounded-lg bg-warn-100 p-3">{feedback}</p> : <ReviewApplication id={id} revision={revision} pending={status === "pending"} />}
          </div>
        </div>
      </details>
    ))}
  </section>;
}
