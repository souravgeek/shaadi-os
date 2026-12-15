import { handle } from "@/server/http";
import { getVendor, listPaymentRequests, weddingState } from "@/server/services";
import { categoryById } from "@/domain/config";
// Export: CSV of the full ledger (opens in Excel). PDF export is designed, not built.
export const GET = handle((_req, p: { id: string }) => {
  const s = weddingState(p.id);
  const rows: (string | number)[][] = [["Type", "Category", "Vendor", "Milestone", "Amount", "Status", "Paid on", "Receipt", "Side"]];
  for (const b of s.bookings) {
    rows.push(["Contract", categoryById(b.categoryId)?.label ?? b.categoryId, getVendor(b.vendorId).name, "", b.contractAmount, b.status, "", "", b.paidBySide]);
  }
  for (const pr of listPaymentRequests({ weddingId: p.id })) {
    rows.push(["Payment", "", pr.vendorName, pr.milestoneLabel, pr.amount, pr.status, pr.payment?.paidAt.slice(0, 10) ?? "", pr.payment?.receiptNo ?? "", ""]);
  }
  for (const d of s.decisions.filter((x) => x.decision === "yes" && x.contractAmount)) {
    rows.push(["Off-platform", categoryById(d.categoryId)?.label ?? d.categoryId, d.vendorName ?? "", "Advance", d.advancePaid ?? 0, `contract ${d.contractAmount}`, "", "", d.paidBySide ?? ""]);
  }
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  return new Response(csv, { headers: { "content-type": "text/csv", "content-disposition": `attachment; filename="ledger-${p.id}.csv"` } });
});
