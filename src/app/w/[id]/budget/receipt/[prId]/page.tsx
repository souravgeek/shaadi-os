import { notFound } from "next/navigation";
import { MARKETPLACE } from "@/domain/config";
import { BRAND } from "@/lib/brand";
import { fmtDate, inr } from "@/lib/format";
import { pageCtx } from "@/server/page";
import { listPaymentRequests, weddingState } from "@/server/services";

export const dynamic = "force-dynamic";

/** Printable receipt. Test payments carry a TEST watermark and say they are not tax invoices. */
export default async function Receipt({ params }: { params: Promise<{ id: string; prId: string }> }) {
  const { id, prId } = await params;
  const { allow } = await pageCtx(id);
  if (!allow("budget.view")) notFound();
  const p = listPaymentRequests({ weddingId: id }).find((x) => x.id === prId);
  if (!p?.payment) notFound();
  const s = weddingState(id);
  return (
    <div className="relative mx-auto max-w-xl overflow-hidden rounded-[10px] border border-line bg-paper p-8">
      {p.simulated && <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center font-serif text-[120px] font-bold text-risk-600/10 -rotate-12">TEST</div>}
      <div className="flex justify-between"><span className="font-serif text-xl">{BRAND.name}</span><span className="text-sm text-muted">{p.payment.receiptNo}</span></div>
      <h1 className="mt-6 font-serif text-3xl">Payment receipt</h1>
      {p.simulated && <p className="mt-2 rounded bg-warn-100 px-2 py-1 text-sm text-warn-600">Test payment: no real money moved. This is not a valid tax invoice.</p>}
      <dl className="mt-6 grid grid-cols-2 gap-y-2 text-sm">
        <dt className="text-muted">Paid by</dt><dd>{s.wedding.coupleNames.bride} &amp; {s.wedding.coupleNames.groom}</dd>
        <dt className="text-muted">Paid to</dt><dd>{p.vendorName}</dd>
        <dt className="text-muted">For</dt><dd>{p.milestoneLabel}</dd>
        <dt className="text-muted">Method</dt><dd>{p.payment.method.toUpperCase()} (test checkout)</dd>
        <dt className="text-muted">Date</dt><dd>{fmtDate(p.payment.paidAt.slice(0, 10))}</dd>
        <dt className="text-muted">Amount</dt><dd className="font-semibold tnum">{inr(p.amount)}</dd>
        <dt className="text-muted">Status</dt><dd>{p.status === "released" ? "Released to the vendor" : p.status === "paid_held" ? "Held until you confirm delivery" : p.status}</dd>
      </dl>
      <p className="mt-6 text-xs text-muted">There are no extra charges to the couple. The vendor's statement shows the platform commission ({MARKETPLACE.commissionPct}%), payment fee ({MARKETPLACE.transactionFeePct}%) and GST on those fees ({MARKETPLACE.gstOnFeesPct}%).</p>
      <p className="mt-6 text-xs text-muted print:hidden">Use your browser's Print to save this as a PDF.</p>
    </div>
  );
}
