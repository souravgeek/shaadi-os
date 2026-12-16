import { forgetKey, guard } from "@/server/access";
import { can } from "@/domain/permissions";
import { body, handle } from "@/server/http";
import { deleteWedding, getWedding, updateWedding } from "@/server/services";
export const GET = handle(async (_req, p: { id: string }) => {
  const viewer = await guard(p.id);
  const b = getWedding(p.id);
  const { ownerKeyHash: _o, ...full } = b.wedding;
  // Family collaborators don't see money (decision 2026-12-16).
  const { totalBudget: _t, budgetSplit: _s, approvalLimit: _a, twoPersonThreshold: _2, payerSplit: _p, flexibilityPct: _f, ...noMoney } = full;
  const wedding = can(viewer.role, "budget.view") ? full : noMoney;
  return { ...b, wedding, contacts: b.contacts.map(({ inviteKeyHash: _k, ...c }) => c) };
});
export const PATCH = handle(async (req, p: { id: string }) => {
  const viewer = await guard(p.id, "settings");
  return updateWedding(p.id, await body(req), viewer);
});
// "Delete my wedding" (Part B §16.3): removes every row that belongs to it.
export const DELETE = handle(async (_req, p: { id: string }) => {
  await guard(p.id, "settings");
  const out = deleteWedding(p.id);
  await forgetKey(p.id);
  return out;
});
