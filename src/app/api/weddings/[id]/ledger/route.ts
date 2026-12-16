import { guard } from "@/server/access";
import { handle } from "@/server/http";
import { getVendor, listPaymentRequests, weddingState } from "@/server/services";
import { categoryById } from "@/domain/config";
// Full ledger as CSV (opens in Excel). Test-mode payments are labelled and kept apart from real money.
export const GET = handle(async (_req, p: { id: string }) => {
  await guard(p.id, "budget.view");
  const s = weddingState(p.id);
  const rows: (string | number)[][] = [["Type", "Category", "Vendor", "Milestone / note", "Amount (INR)", "Status", "Paid on", "Receipt", "Paid by", "Money"]];
  for (const b of s.bookings) rows.push(["Contract", categoryById(b.categoryId)?.label ?? b.categoryId, getVendor(b.vendorId).name, "", b.contractAmount, b.status, "", "", b.paidBySide, ""]);
  for (const pr of listPaymentRequests({ weddingId: p.id })) rows.push(["Platform payment", "", pr.vendorName, pr.milestoneLabel, pr.amount, pr.status, pr.payment?.paidAt.slice(0, 10) ?? "", pr.payment?.receiptNo ?? "", "", pr.simulated ? "TEST (not real money)" : "real"]);
  for (const d of s.decisions.filter((x) => x.decision === "yes" && x.contractAmount)) rows.push(["Contract (off-platform)", categoryById(d.categoryId)?.label ?? d.categoryId, d.vendorName ?? "", "", d.contractAmount ?? 0, "committed", "", "", d.paidBySide ?? "", ""]);
  for (const o of s.outsidePayments) rows.push(["Outside payment", categoryById(o.categoryId ?? "")?.label ?? "", o.vendorName, o.note ?? o.mode, o.amount, o.vendorConfirmed ? "vendor confirmed" : "logged", o.paidOn, o.receiptRef ?? "", o.paidBySide, `real (${o.mode})`]);
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="ledger-${p.id}.csv"` } });
});
