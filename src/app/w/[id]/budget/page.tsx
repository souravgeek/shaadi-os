import { BudgetTotal } from "@/components/budget/BudgetTotal";
import { notFound as denied } from "next/navigation";
import Link from "next/link";
import { availableActions } from "@/domain/payments";
import { MARKETPLACE, VENDOR_CATEGORIES } from "@/domain/config";
import { BudgetBar, Chip, TestModeBanner } from "@/components/ui";
import { PaymentActions } from "@/components/budget/PaymentActions";
import { OutsidePayments } from "@/components/budget/OutsidePayments";
import { fmtDate, inr, inrShort } from "@/lib/format";
import { pageCtx } from "@/server/page";
import { listPaymentRequests, weddingState } from "@/server/services";
import { cx } from "@/lib/format";

export const dynamic = "force-dynamic";

const STATUS: Record<string, { label: string; tone: "neutral" | "good" | "warn" | "risk" | "brand" | "info" }> = {
  requested: { label: "Needs approval", tone: "warn" },
  approved: { label: "Approved, ready to pay", tone: "info" },
  paid_held: { label: "Paid (test), held", tone: "brand" },
  released: { label: "Released to vendor", tone: "good" },
  disputed: { label: "Disputed", tone: "risk" },
  refunded: { label: "Refunded", tone: "neutral" },
  rejected: { label: "Rejected", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};
const STEPS = ["requested", "approved", "paid_held", "released"] as const;
const STEP_LABEL = ["Requested", "Approved", "Paid and held", "Released"];

export default async function BudgetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { viewer, allow } = await pageCtx(id);
  if (!(await pageCtx(id)).allow("budget.view") && (await pageCtx(id)).viewer.role !== "admin") denied();
  const s = weddingState(id);
  const prs = listPaymentRequests({ weddingId: id });
  const queue = prs.filter((p) => ["requested", "approved", "paid_held", "disputed"].includes(p.status));
  const history = prs.filter((p) => !queue.includes(p));
  const b = s.budget;
  const offPlatform = s.decisions.filter((d) => d.decision === "yes" && d.contractAmount);
  const split = s.wedding.payerSplit ?? { bride: 50, groom: 50, couple: 0 };
  const role = viewer.readOnly ? "family" : viewer.role;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-rule pb-4">
        <div>
          <h1 className="font-serif text-3xl">Budget and payments</h1>
          <p className="mt-1 text-sm text-muted">
            {inrShort(s.wedding.totalBudget)} budget{s.wedding.flexibilityPct ? `, can stretch to ${inrShort(b.ceiling)}` : ""} · who pays: bride's family {split.bride}%, groom's family {split.groom}%{split.couple ? `, the couple ${split.couple}%` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          {allow("settings") && <Link href={`/onboarding/${id}?step=4`} className="btn-secondary">Edit budget</Link>}
          <a href={`/api/weddings/${id}/ledger`} className="btn-secondary">Export ledger (CSV)</a>
        </div>
      </header>
      {allow("budget.edit") && !allow("settings") && <BudgetTotal weddingId={id} amount={s.wedding.totalBudget} />}
      <TestModeBanner />

      <section className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-5">
        {[
          ["Planned", inrShort(b.totals.planned), ""],
          ["Committed", inrShort(b.totals.committed), `${b.utilisationPct}% of budget`],
          ["Real paid", inrShort(b.totals.paid), "cash, UPI, bank"],
          ["Test paid", inrShort(b.totals.testPaid), "simulated, not counted"],
          ["Left to commit", inrShort(b.totals.remaining), b.overCeiling ? "over your ceiling" : ""],
        ].map(([l, v, sub]) => (
          <div key={l}>
            <div className="text-xs text-muted">{l}</div>
            <div className="font-serif text-3xl tnum">{v}</div>
            {sub && <div className="text-xs text-muted">{sub}</div>}
          </div>
        ))}
      </section>
      {b.contingency.usedPct >= 50 && (
        <p className={cx("text-sm", b.contingency.usedPct >= 80 ? "text-risk-600" : "text-warn-600")}>
          Over-plan categories have used {b.contingency.usedPct}% of your contingency ({inr(b.contingency.used)} of {inr(b.contingency.planned)}).
        </p>
      )}

      <section>
        <h2 className="font-serif text-2xl">Payment requests</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          How payments work (test mode today): {MARKETPLACE.policy.advance} {MARKETPLACE.policy.milestone} {MARKETPLACE.policy.final} The primary contact can approve up to {inr(s.wedding.approvalLimit)}; above {inr(s.wedding.twoPersonThreshold ?? MARKETPLACE.twoPersonThreshold)} two people must approve.
        </p>
        <ul className="mt-4 divide-y divide-rule border-y border-rule">
          {queue.map((p) => {
            const step = STEPS.indexOf(p.status as (typeof STEPS)[number]);
            return (
              <li key={p.id} className="py-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{p.vendorName}</div>
                    <div className="text-xs text-muted">{p.milestoneLabel} · due {fmtDate(p.dueDate)}{(p.approvals ?? []).length ? ` · approved by ${(p.approvals ?? []).map((a) => a.by.split(" ")[0]).join(" and ")}` : ""}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-serif text-xl tnum">{inr(p.amount)}</div>
                    <Chip tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Chip>
                  </div>
                  {!viewer.readOnly && <PaymentActions id={p.id} actions={availableActions(p.status, role).filter(action => allow(action === "approve" || action === "reject" ? "payments.approve" : "payments.pay"))} amount={p.amount} stillNeeded={p.stillNeeded} />}
                </div>
                <ol className="mt-3 flex flex-wrap gap-x-1 text-xs" aria-label="Escrow timeline">
                  {STEP_LABEL.map((l, i) => (
                    <li key={l} className={cx("flex items-center gap-1", i <= step ? "text-ink" : "text-muted")}>
                      <span className={cx("h-2 w-2 rounded-full", i <= step ? "bg-maroon-600" : "bg-line")} />{l}{i < 3 && <span className="mx-1 text-line">—</span>}
                    </li>
                  ))}
                  {p.status === "disputed" && <li className="ml-2 text-risk-600">Disputed: support will review the evidence</li>}
                </ol>
                {p.history.filter((h) => h.note).slice(-1).map((h, i) => <p key={i} className="mt-1 text-xs text-muted">{h.note}</p>)}
              </li>
            );
          })}
          {!queue.length && <li className="py-4 text-sm text-muted">No open payment requests. Vendors you book on the platform raise them against milestones.</li>}
        </ul>
        {!allow("payments.approve") && !viewer.readOnly && <p className="mt-2 text-xs text-muted">Your role can see payments but not approve them. The couple or the primary contact approves.</p>}
      </section>

      <OutsidePayments weddingId={id} items={s.outsidePayments} categories={VENDOR_CATEGORIES.map((c) => ({ id: c.id, label: c.singular }))} canLog={allow("payments.log")} />

      <section className="overflow-x-auto">
        <h2 className="font-serif text-2xl">By category</h2>
        <p className="mt-1 text-sm text-muted">Committed includes vendors booked outside the platform. Paid counts real money only.</p>
        <table className="mt-3 w-full min-w-[680px] text-sm">
          <thead className="text-left text-xs text-muted">
            <tr><th className="py-2 font-medium">Category</th><th className="w-1/4" /><th className="text-right font-medium">Planned</th><th className="text-right font-medium">Committed</th><th className="text-right font-medium">Paid</th><th className="text-right font-medium">Still owed</th></tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {b.lines.map((l) => (
              <tr key={l.bucket}>
                <td className="py-2">{l.label} <span className="text-xs text-muted">{l.plannedPct}%</span>{l.status === "over" && <span className="ml-1 text-xs font-medium text-risk-600">+{l.overByPct}%</span>}{l.status === "near" && <span className="ml-1 text-xs text-warn-600">near limit</span>}</td>
                <td className="px-3"><BudgetBar planned={l.planned} committed={l.committed} paid={l.paid} compact /></td>
                <td className="text-right">{inr(l.planned)}</td>
                <td className="text-right">{inr(l.committed)}</td>
                <td className="text-right">{inr(l.paid)}</td>
                <td className="text-right">{inr(l.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="grid gap-8 lg:grid-cols-2">
        <div>
          <h2 className="font-serif text-2xl">Between the families</h2>
          <p className="mt-1 text-sm text-muted">Who has paid what (real and test payments), against the agreed split of {split.bride}:{split.groom}{split.couple ? ` with the couple covering ${split.couple}%` : ""}.</p>
          <dl className="mt-3 grid grid-cols-2 gap-4">
            <div><dt className="text-xs text-muted">Bride's family paid</dt><dd className="font-serif text-2xl tnum">{inr(s.settlement.paidBride)}</dd></div>
            <div><dt className="text-xs text-muted">Groom's family paid</dt><dd className="font-serif text-2xl tnum">{inr(s.settlement.paidGroom)}</dd></div>
          </dl>
          <p className="mt-3 text-sm">{s.settlement.transfer ? <>To settle the agreed split, the <b>{s.settlement.transfer.from}'s side</b> owes the {s.settlement.transfer.to}'s side <b>{inr(s.settlement.transfer.amount)}</b>.</> : "All square."}</p>
        </div>
        <div>
          <h2 className="font-serif text-2xl">Booked outside the platform</h2>
          <ul className="mt-3 divide-y divide-rule text-sm">
            {offPlatform.map((d) => <li key={d.categoryId} className="flex justify-between gap-2 py-2"><span>{d.vendorName}<span className="block text-xs text-muted">{VENDOR_CATEGORIES.find((c) => c.id === d.categoryId)?.singular}</span></span><span className="tnum">{inr(d.contractAmount)}</span></li>)}
            {!offPlatform.length && <li className="py-2 text-muted">None yet. Mark a vendor as finalized on any vendor page to add one.</li>}
          </ul>
        </div>
      </section>

      <section>
        <h2 className="font-serif text-2xl">Payment history</h2>
        <ul className="mt-3 divide-y divide-rule text-sm">
          {history.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="flex-1">{p.vendorName} · {p.milestoneLabel}{p.payment && <span className="text-xs text-muted"> · {p.payment.method.toUpperCase()} · {p.payment.receiptNo}</span>}</span>
              <Chip tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Chip>
              <span className="w-28 text-right tnum">{inr(p.amount)}</span>
              {p.payment && <Link className="text-xs text-maroon-700 underline" href={`/w/${id}/budget/receipt/${p.id}`}>Receipt</Link>}
            </li>
          ))}
          {!history.length && <li className="py-2 text-muted">No completed payments yet.</li>}
        </ul>
      </section>
    </div>
  );
}
