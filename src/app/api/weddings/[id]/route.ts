import { forgetKey, guard } from "@/server/access";
import { allows } from "@/domain/permissions";
import { body, handle } from "@/server/http";
import { deleteWedding, getWedding, updateWedding } from "@/server/services";
export const GET = handle(async (_req, p: { id: string }) => {
  const viewer = await guard(p.id);
  const b = getWedding(p.id);
  const { ownerKeyHash: _o, ...full } = b.wedding;
  // Return only the fields the current role can use.
  const { totalBudget: _t, budgetSplit: _s, approvalLimit: _a, twoPersonThreshold: _2, payerSplit: _p, flexibilityPct: _f, ...noMoney } = full;
  const wedding = allows(viewer, "budget.view") ? full : noMoney;
  const contacts = b.contacts.map(({ inviteKeyHash: _k, ...c }) => {
    if (allows(viewer, "settings") || c.id === viewer.contactId) return c;
    const { phone, whatsapp, email, ...safe } = c;
    return safe;
  });
  return { ...b, wedding, contacts };
});
export const PATCH = handle(async (req, p: { id: string }) => {
  const patch = await body<Parameters<typeof updateWedding>[1]>(req);
  const budgetOnly = patch && Object.keys(patch).length === 1 && typeof patch.totalBudget === "number";
  const viewer = await guard(p.id, budgetOnly ? "budget.edit" : "settings");
  const updated = updateWedding(p.id, patch, viewer);
  return budgetOnly ? { totalBudget: updated.totalBudget } : updated;
});
// "Delete my wedding" (Part B §16.3): removes every row that belongs to it.
export const DELETE = handle(async (_req, p: { id: string }) => {
  await guard(p.id, "settings");
  const out = deleteWedding(p.id);
  await forgetKey(p.id);
  return out;
});
