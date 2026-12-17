import type { ActorRole, Contact, MemberRole } from "./types";

/**
 * What each workspace role may do (Part D §29.3). The server checks these on every request;
 * the UI only mirrors them by hiding what a role cannot use.
 */
export type Capability =
  | "settings" // edit wedding setup, members, delete
  | "events.edit"
  | "events.toggle"
  | "vendors.view"
  | "vendors.shortlist"
  | "vendors.share" // share contact / request quotes / log calls
  | "vendors.accept" // accept a quote
  | "vendors.finalize"
  | "guests.view_all"
  | "guests.edit_all"
  | "guests.edit_side"
  | "guests.edit_own" // own household and quota only
  | "guests.export"
  | "guests.phones"
  | "guests.campaign"
  | "menu.edit"
  | "menu.freeze"
  | "menu.comment"
  | "stay.manage"
  | "budget.view"
  | "budget.edit"
  | "payments.approve"
  | "payments.pay"
  | "payments.log"
  | "tasks.all"
  | "dayof.run"
  | "documents.all";

const ALL: Capability[] = [
  "settings", "events.edit", "events.toggle", "vendors.view", "vendors.shortlist", "vendors.share", "vendors.accept", "vendors.finalize",
  "guests.view_all", "guests.edit_all", "guests.edit_side", "guests.edit_own", "guests.export", "guests.phones", "guests.campaign",
  "menu.edit", "menu.freeze", "menu.comment", "stay.manage", "budget.view", "budget.edit", "payments.approve", "payments.pay", "payments.log",
  "tasks.all", "dayof.run", "documents.all",
];

export const ROLE_CAPS: Record<MemberRole | "admin" | "vendor", Capability[]> = {
  owner: ALL,
  primary_contact: [
    "events.edit", "vendors.view", "vendors.shortlist", "vendors.share", "vendors.accept", "vendors.finalize",
    "guests.view_all", "guests.edit_side", "guests.edit_own", "guests.export", "guests.phones", "guests.campaign",
    "menu.comment", "stay.manage", "budget.view", "payments.approve", "payments.pay", "payments.log", "tasks.all", "dayof.run",
  ],
  family: ["vendors.view", "guests.edit_own", "menu.comment"],
  coordinator: [
    "events.edit", "events.toggle", "vendors.view", "vendors.shortlist", "vendors.share",
    "guests.view_all", "guests.edit_all", "guests.edit_side", "guests.edit_own", "guests.campaign",
    "menu.edit", "menu.comment", "stay.manage", "budget.view", "tasks.all", "dayof.run",
  ],
  // Admin opens workspaces in read-only support view (Part D §29.5 test 56).
  admin: ["vendors.view", "guests.view_all", "budget.view"],
  vendor: [],
};

export function can(role: ActorRole | MemberRole, cap: Capability): boolean {
  const caps = ROLE_CAPS[role as keyof typeof ROLE_CAPS];
  return !!caps && caps.includes(cap);
}

export function roleOf(c: Pick<Contact, "role" | "isOwner" | "isPrimary">): MemberRole {
  return c.role ?? (c.isOwner ? "owner" : c.isPrimary ? "primary_contact" : "family");
}

export const ROLE_LABEL: Record<string, string> = {
  owner: "Couple",
  primary_contact: "Primary contact",
  family: "Family collaborator",
  coordinator: "Coordinator",
  vendor: "Vendor",
  admin: "Admin (support view)",
};

/** Who can do it instead, for "Only Ananya or Rohan can accept quotes" messages (§29.4). */
export function whoCan(cap: Capability, contacts: Contact[]): string {
  const names = contacts.filter((c) => can(roleOf(c), cap)).map((c) => c.name.split(" ")[0]);
  if (!names.length) return "the couple";
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
}

/** Workspace sections a role sees in the navigation (§29.1: hide, don't disable). */
export type Section = "home" | "events" | "vendors" | "guests" | "communications" | "cards" | "stay" | "menu" | "budget" | "checklist" | "documents" | "dayof";
export function visibleSections(role: ActorRole | MemberRole): Section[] {
  const s: Section[] = ["home", "events"];
  if (can(role, "vendors.view")) s.push("vendors");
  s.push("guests");
  if (can(role, "guests.campaign")) s.push("communications");
  s.push("cards");
  if (can(role, "stay.manage") || role === "family") s.push("stay");
  s.push("menu");
  if (can(role, "budget.view")) s.push("budget");
  s.push("checklist");
  if (role !== "family") s.push("documents");
  if (can(role, "dayof.run") || role === "family") s.push("dayof");
  return s;
}
