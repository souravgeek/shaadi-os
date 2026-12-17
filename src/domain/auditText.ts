import type { AuditEntry } from "./types";

const FIELD: Record<string, string> = {
  preferences: "wedding preferences", onboardingStep: "onboarding progress", totalBudget: "budget", budgetSplit: "budget split", mainDate: "wedding date",
  weddingCity: "wedding city", traditionIds: "traditions", communityIds: "community", pincode: "venue pincode", payerSplit: "who pays", flexibilityPct: "budget flexibility",
  brideCity: "bride's city", groomCity: "groom's city", coupleNames: "names", datesDecided: "date status", fundedBy: "funding", approvalLimit: "approval limit",
};

/** Human-readable audit lines for the admin console (Part A §1.2: no raw keys). */
export function describeAudit(a: AuditEntry, couple?: string): string {
  const who = a.actor.includes(":") ? a.actor.split(":").slice(1).join(":") : a.actor === "owner" ? "The couple" : a.actor === "system" ? "System" : a.actor === "vendor" ? "Vendor" : a.actor === "admin" ? "Support" : a.actor;
  const where = couple ? ` (${couple})` : "";
  const d = a.detail;
  switch (true) {
    case a.action === "permissions_changed": return `Administrator updated workspace permissions (revision ${a.entityId}). ${d ?? ""}`;
    case a.action === "create" && a.entity === "wedding": return `${who} started planning a new wedding${where}`;
    case a.action === "update" && a.entity === "wedding": {
      const fields = (d ?? "").split(",").map((f) => FIELD[f.trim()] ?? null).filter(Boolean);
      return `${who} updated ${fields.length ? fields.join(", ") : "the wedding setup"}${where}`;
    }
    case a.action === "finish_onboarding": return `${who} finished onboarding; the workspace was generated${where}`;
    case a.action === "replace" && a.entity === "events": return `${who} saved the event plan${where}`;
    case a.action === "create_lead": return `${who} shared their contact with ${d ?? "a vendor"}${where}`;
    case a.action.startsWith("lead:"): return `Lead moved to ${a.action.slice(5).replace("_", " ")} by ${who}${where}`;
    case a.action === "create_quote": return `Vendor sent a quote${where}`;
    case a.action === "accept_quote": return `${who} accepted a quote and booked ${d ?? "a vendor"}${where}`;
    case a.action === "counter_offer": return `${who} sent a counter-offer${d ? `: ${d}` : ""}${where}`;
    case a.action === "payment_request": return `Vendor requested a payment${where}`;
    case a.action.startsWith("payment:"): return `${who} chose "${a.action.slice(8).replace("_", " ")}" on a payment${where}`;
    case a.action === "outside_payment": return `${who} logged an outside payment${d ? ` (${d})` : ""}${where}`;
    case a.action.startsWith("decision:"): return `${who} marked ${a.entityId.replace("_", " ")} as ${a.action.slice(9).replace("_", " ")}${where}`;
    case a.action === "call_campaign": return `${who} ran an RSVP call campaign (simulated)${where}`;
    case a.action === "verify": return `${who} verified vendor ${d ?? a.entityId}`;
    case a.action === "unverify": return `${who} rejected verification for ${d ?? a.entityId}${d ? "" : ""}`;
    case a.action === "demo_reset": return "Demo weddings were reset to the sample data";
    case a.action === "seed": return `Sample wedding created${where}`;
    case a.action === "menu_freeze": return `${who} froze the menu${d ? ` for ${d}` : ""}${where}`;
    case a.action === "rooms_allocate": return `${who} allocated rooms${where}`;
    case a.action === "delay": return `${who} marked a delay${d ? `: ${d}` : ""}${where}`;
    case a.action === "invite_member": return `${who} created an invite link for ${d ?? "a family member"}${where}`;
    case a.action === "guest_approve": return `${who} approved quota guests${where}`;
    case a.action.startsWith("tool:"): return `Assistant used ${a.action.slice(5).replace("_", " ")}${where}`;
    case a.action === "view": return `${who} opened the workspace in support view${where}`;
    default: return `${who}: ${a.action.replace(/_/g, " ")} ${a.entity.replace(/_/g, " ")}${where}`;
  }
}
