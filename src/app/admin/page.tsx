import { adminOverview, listPaymentRequests } from "@/server/services";
import { categoryById, cityLabel } from "@/domain/config";
import { availableActions } from "@/domain/payments";
import { VerifyButton } from "@/components/admin/VerifyButton";
import { PaymentActions } from "@/components/budget/PaymentActions";
import { SectionTitle } from "@/components/ui";
import { inr, inrShort, relTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default function AdminPage() {
  const a = adminOverview();
  const disputes = listPaymentRequests({}).filter((p) => p.status === "disputed");
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <header>
        <p className="text-sm text-muted">Internal operations</p>
        <h1 className="font-serif text-3xl font-semibold">Admin console</h1>
      </header>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {[
          ["Vendors", a.vendors],
          ["Verified", a.verified],
          ["Weddings", a.weddings],
          ["Leads", a.leads],
          ["Lead → booked", `${a.leadToBooked}%`],
          ["Late responses (24h)", a.slaBreaches],
          ["Booked value (GMV)", inrShort(a.gmv)],
          ["Platform revenue", inrShort(a.take)],
        ].map(([l, v]) => (
          <div key={l as string} className="card p-3 sm:p-3">
            <div className="font-serif text-xl font-semibold">{v}</div>
            <div className="text-[11px] text-muted">{l}</div>
          </div>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card">
          <SectionTitle title={`Waiting for verification (${a.pendingVerification.length})`} sub="Check GST, PAN, bank account and portfolio. Only verified vendors can receive leads." />
          <ul className="max-h-[480px] divide-y divide-line overflow-y-auto">
            {a.pendingVerification.map((v) => (
              <li key={v.id} className="flex items-center gap-2 py-2 text-sm">
                <span className="flex-1">
                  <b>{v.name}</b>
                  <span className="block text-xs text-muted">
                    {categoryById(v.categoryId)?.label} · {cityLabel(v.city)} · GSTIN on file · PAN on file
                  </span>
                </span>
                <VerifyButton vendorId={v.id} />
              </li>
            ))}
          </ul>
        </section>
        <div className="space-y-4">
          <section className="card">
            <SectionTitle title="Disputes" sub="The money stays held until you decide." />
            {disputes.length ? (
              <ul className="divide-y divide-line">
                {disputes.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    <span className="flex-1">
                      {p.vendorName} · {p.milestoneLabel} · {inr(p.amount)}
                    </span>
                    <PaymentActions id={p.id} actions={availableActions(p.status, "admin")} amount={p.amount} portal="admin" />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No open disputes.</p>
            )}
          </section>
          <section className="card">
            <SectionTitle title="Audit log" sub="Every action by people, vendors and the AI is recorded." />
            <ul className="space-y-1 text-xs">
              {a.audit.map((e) => (
                <li key={e.id} className="flex gap-2">
                  <span className="w-16 shrink-0 text-muted">{relTime(e.at)}</span>
                  <span className="font-mono">{e.actor}</span>
                  <span>{e.action}</span>
                  <span className="truncate text-muted">{e.detail ?? e.entityId}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
