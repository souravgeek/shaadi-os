import Link from "next/link";
import { listPaymentRequests, weddingState } from "@/server/services";
import { availableActions } from "@/domain/payments";
import { BudgetBar, Chip, SectionTitle } from "@/components/ui";
import { PaymentActions } from "@/components/budget/PaymentActions";
import { fmtDate, inr, inrShort } from "@/lib/format";
import { session } from "@/lib/session";
import { MARKETPLACE } from "@/domain/config";

export const dynamic = "force-dynamic";

const STATUS: Record<string, { label: string; tone: "neutral" | "good" | "warn" | "risk" | "brand" | "info" }> = {
  requested: { label: "Needs approval", tone: "warn" },
  approved: { label: "Approved, ready to pay", tone: "info" },
  paid_held: { label: "Paid, held until delivered", tone: "brand" },
  released: { label: "Released to vendor", tone: "good" },
  disputed: { label: "Disputed", tone: "risk" },
  refunded: { label: "Refunded", tone: "neutral" },
  rejected: { label: "Rejected", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export default async function BudgetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = weddingState(id);
  const { role } = await session();
  const prs = listPaymentRequests({ weddingId: id });
  const queue = prs.filter((p) => ["requested", "approved", "paid_held", "disputed"].includes(p.status));
  const history = prs.filter((p) => !queue.includes(p));
  const b = s.budget;
  const offPlatform = s.decisions.filter((d) => d.decision === "yes" && d.contractAmount);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold">Budget and payments</h1>
          <p className="text-sm text-muted">
            {inrShort(s.wedding.totalBudget)} budget · {s.wedding.flexibilityPct ? `can stretch to ${inrShort(b.ceiling)}` : "fixed"} · paid by {s.wedding.fundedBy}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/onboarding/${id}?step=4`} className="btn-secondary">
            Edit split
          </Link>
          <a href={`/api/weddings/${id}/ledger`} className="btn-secondary">
            Export ledger (CSV)
          </a>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-4">
        {[
          ["Planned", b.totals.planned, ""],
          ["Committed", b.totals.committed, `${b.utilisationPct}% of budget`],
          ["Paid", b.totals.paid, `${b.paidPct}% of budget`],
          ["Left to commit", b.totals.remaining, b.overCeiling ? "Over your ceiling" : ""],
        ].map(([l, v, sub]) => (
          <div key={l as string} className="card">
            <div className="text-xs text-muted">{l}</div>
            <div className={`font-serif text-2xl font-semibold ${(v as number) < 0 ? "text-risk-600" : ""}`}>{inrShort(v as number)}</div>
            {sub && <div className="text-xs text-muted">{sub}</div>}
          </div>
        ))}
      </section>

      {/* Approval queue */}
      <section className="card">
        <SectionTitle title="Payment requests" sub={`Vendors raise requests against booking milestones. You approve, pay, and the money is held until you confirm delivery. The primary contact can approve up to ${inr(s.wedding.approvalLimit)}.`} />
        {queue.length === 0 && <p className="text-sm text-muted">No open requests.</p>}
        <ul className="divide-y divide-line">
          {queue.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{p.vendorName}</div>
                <div className="text-xs text-muted">
                  {p.milestoneLabel} · due {fmtDate(p.dueDate)}
                  {p.payment && ` · receipt ${p.payment.receiptNo}`}
                </div>
              </div>
              <div className="text-right">
                <div className="font-serif text-lg font-semibold">{inr(p.amount)}</div>
                <Chip tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Chip>
              </div>
              <PaymentActions id={p.id} actions={availableActions(p.status, role)} amount={p.amount} overLimit={role === "primary_contact" && p.amount > s.wedding.approvalLimit} />
            </li>
          ))}
        </ul>
        {role === "family" && <p className="mt-2 text-xs text-muted">Family collaborators can view payments but not approve them. Switch roles in the top bar.</p>}
      </section>

      {/* By category */}
      <section className="card overflow-x-auto">
        <SectionTitle title="By category" sub="Planned, committed and paid for each category. Committed includes vendors you booked outside Shaadi OS." />
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th className="py-2">Category</th>
              <th className="w-1/3" />
              <th className="text-right">Planned</th>
              <th className="text-right">Committed</th>
              <th className="text-right">Paid</th>
              <th className="text-right">Balance</th>
            </tr>
          </thead>
          <tbody>
            {b.lines.map((l) => (
              <tr key={l.bucket} className="border-t border-line">
                <td className="py-2">
                  {l.label} <span className="text-xs text-muted">{l.plannedPct}%</span>
                  {l.status === "over" && <span className="ml-1 text-xs font-medium text-risk-600">+{l.overByPct}%</span>}
                  {l.status === "near" && <span className="ml-1 text-xs text-warn-600">near limit</span>}
                </td>
                <td className="px-3">
                  <BudgetBar planned={l.planned} committed={l.committed} paid={l.paid} compact />
                </td>
                <td className="text-right">{inrShort(l.planned)}</td>
                <td className="text-right">{inrShort(l.committed)}</td>
                <td className="text-right">{inrShort(l.paid)}</td>
                <td className="text-right">{inrShort(l.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <SectionTitle title="Bride side vs groom side" sub="Who has paid what so far. Shared payments are split evenly; the default agreed split is 50/50." />
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl bg-maroon-50 p-3">
              <div className="text-xs text-muted">Bride side paid</div>
              <div className="font-serif text-xl font-semibold">{inr(s.settlement.paidBride)}</div>
            </div>
            <div className="rounded-xl bg-maroon-50 p-3">
              <div className="text-xs text-muted">Groom side paid</div>
              <div className="font-serif text-xl font-semibold">{inr(s.settlement.paidGroom)}</div>
            </div>
          </div>
          <p className="mt-3 text-sm">
            {s.settlement.transfer ? (
              <>
                To settle 50/50, the <b>{s.settlement.transfer.from} side</b> owes the {s.settlement.transfer.to} side <b>{inr(s.settlement.transfer.amount)}</b>.
              </>
            ) : (
              "All square."
            )}
          </p>
        </div>
        <div className="card">
          <SectionTitle title="Booked outside Shaadi OS" />
          {offPlatform.length ? (
            <ul className="space-y-2 text-sm">
              {offPlatform.map((d) => (
                <li key={d.categoryId} className="flex justify-between gap-2">
                  <span>
                    {d.vendorName} <span className="text-xs text-muted">· {d.categoryId}</span>
                  </span>
                  <span className="text-right">
                    {inr(d.contractAmount)} <span className="block text-xs text-muted">{inr(d.advancePaid ?? 0)} paid</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">None. Use the &quot;finalized&quot; bar on any vendor category to add one.</p>
          )}
        </div>
      </section>

      <section className="card">
        <SectionTitle title="Payment history" />
        {history.length ? (
          <ul className="divide-y divide-line text-sm">
            {history.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="flex-1">
                  {p.vendorName} · {p.milestoneLabel}
                  {p.payment && <span className="text-xs text-muted"> · {p.payment.method.toUpperCase()} · {p.payment.receiptNo}</span>}
                </span>
                <Chip tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Chip>
                <span className="w-24 text-right font-medium">{inr(p.amount)}</span>
                {p.payout && (
                  <span className="w-full text-xs text-muted sm:w-auto">
                    Vendor received {inr(p.payout.net)} (commission {MARKETPLACE.commissionPct}% {inr(p.payout.commission)}, fee {MARKETPLACE.transactionFeePct}% {inr(p.payout.fee)})
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No completed payments yet.</p>
        )}
      </section>
    </div>
  );
}
