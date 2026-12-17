import type { ActorRole, Contact, MemberRole, Guest, Side } from "./types";

/**
 * What each workspace role may do (Part D §29.3). The server checks these on every request;
 * the UI only mirrors them by hiding what a role cannot use.
 */
export const CAP_LABELS = {
  "settings": "Manage members, ownership and wedding setup",
  "events.edit": "Edit event details",
  "events.toggle": "Change dates and switch events on or off",
  "vendors.view": "Browse vendors",
  "vendors.shortlist": "Shortlist businesses and record enquiries",
  "vendors.share": "Share contact details and negotiate quotes",
  "vendors.accept": "Accept vendor quotes",
  "vendors.finalize": "Finalize vendors and record bookings",
  "guests.view_all": "View every household",
  "guests.edit_own": "Manage guests added personally",
  "guests.edit_side": "Manage guests on the assigned side",
  "guests.edit_all": "Manage all guests and approve requests",
  "guests.export": "Download the visible guest list",
  "guests.phones": "See other households’ phone numbers",
  "guests.campaign": "Run invitation campaigns and reminders",
  "cards.create": "Design and download invitation cards",
  "menu.edit": "Change menus",
  "menu.freeze": "Lock or reopen menus",
  "menu.comment": "Leave menu comments",
  "stay.view": "View stay and travel plans",
  "stay.manage": "Manage hotels and room allocations",
  "budget.view": "View the budget and payment history",
  "budget.edit": "Change the total budget",
  "payments.approve": "Approve or reject payment requests",
  "payments.pay": "Pay, confirm milestones and raise disputes",
  "payments.log": "Record outside payments",
  "tasks.own": "Create and manage personal tasks",
  "tasks.all": "Manage and assign everyone’s tasks",
  "dayof.view": "View the wedding day schedule",
  "dayof.run": "Run the schedule and manage delays",
  "documents.all": "View the documents checklist",
};
export type Capability = keyof typeof CAP_LABELS;
export const ALL = Object.keys(CAP_LABELS) as Capability[];
export const managedRoles = ["primary_contact", "family", "coordinator"] as const;
export type ManagedRole = typeof managedRoles[number];
export type Grants = Record<ManagedRole, Capability[]>;
export type Policy = { revision: number; grants: Grants; updatedAt?: string };
export const requires: Partial<Record<Capability, Capability[]>> = {
  "events.toggle": ["events.edit"],
  "vendors.shortlist": ["vendors.view"],
  "vendors.share": ["vendors.shortlist"],
  "vendors.accept": ["vendors.share", "budget.view"],
  "vendors.finalize": ["vendors.shortlist", "budget.view"],
  "guests.edit_side": ["guests.view_all", "guests.edit_own"],
  "guests.edit_all": ["guests.edit_side"],
  "guests.phones": ["guests.view_all"],
  "guests.export": ["guests.view_all"],
  "guests.campaign": ["guests.view_all"],
  "stay.manage": ["stay.view", "guests.view_all"],
  "budget.edit": ["budget.view"],
  "payments.approve": ["budget.view"],
  "payments.pay": ["budget.view"],
  "payments.log": ["budget.view"],
  "tasks.all": ["tasks.own"],
  "dayof.run": ["dayof.view"],
};

export function protectedReason(role: ManagedRole, cap: Capability) {
  if (cap === "settings") return "Reserved for wedding owners";
  if (role !== "primary_contact" && (cap === "payments.approve" || cap === "payments.pay"))
    return "Reserved for owners and primary contacts";
  return "";
}

// Include prerequisites when granting. Remove dependants when revoking.
export function changeGrant(current: Capability[], cap: Capability, enabled: boolean): Capability[] {
  const next = new Set(current);
  function add(key: Capability) {
    next.add(key);
    requires[key]?.forEach(add);
  }
  function remove(key: Capability) {
    next.delete(key);
    for (const other of next) if (requires[other]?.includes(key)) remove(other);
  }
  if (enabled) add(cap);
  else remove(cap);
  return ALL.filter(c => next.has(c));
}

export const ROLE_CAPS: Record<MemberRole | "admin" | "vendor", Capability[]> = {
  owner: ALL,
  primary_contact: ["tasks.own", "dayof.view", "stay.view", "documents.all", "cards.create",
    "events.edit", "vendors.view", "vendors.shortlist", "vendors.share", "vendors.accept", "vendors.finalize",
    "guests.view_all", "guests.edit_side", "guests.edit_own", "guests.export", "guests.phones", "guests.campaign",
    "menu.comment", "stay.manage", "budget.view", "payments.approve", "payments.pay", "payments.log", "tasks.all", "dayof.run",
  ],
  family: ["tasks.own", "dayof.view", "stay.view", "cards.create", "vendors.view", "guests.edit_own", "menu.comment"],
  coordinator: ["tasks.own", "dayof.view", "stay.view", "documents.all", "cards.create",
    "events.edit", "events.toggle", "vendors.view", "vendors.shortlist", "vendors.share",
    "guests.view_all", "guests.edit_all", "guests.edit_side", "guests.edit_own", "guests.campaign",
    "menu.edit", "menu.comment", "stay.manage", "budget.view", "tasks.all", "dayof.run",
  ],
  // Admin opens workspaces in read-only support view (Part D §29.5 test 56).
  admin: ["documents.all", "cards.create", "vendors.view", "guests.view_all", "budget.view"],
  vendor: [],
};

export function defaultGrants(): Grants {
  return { primary_contact: [...ROLE_CAPS.primary_contact], family: [...ROLE_CAPS.family], coordinator: [...ROLE_CAPS.coordinator] };
}

export function grantsFor(role: ActorRole, policy?: Policy): Capability[] {
  if (policy && managedRoles.some(r => r === role)) return policy.grants[role as ManagedRole];
  return Object.hasOwn(ROLE_CAPS, role) ? ROLE_CAPS[role as keyof typeof ROLE_CAPS] : [];
}

export function can(role: ActorRole, cap: Capability, policy?: Policy) {
  return grantsFor(role, policy).includes(cap);
}

export function allows(viewer: { role: ActorRole; permissions?: Capability[] }, cap: Capability) {
  return (viewer.permissions ?? grantsFor(viewer.role)).includes(cap);
}

export function canEditGuest(viewer: { role: ActorRole; permissions?: Capability[]; side?: Side; contactId?: string; readOnly: boolean }, guest: Pick<Guest, "side" | "addedByContactId">) {
  if (viewer.readOnly) return false;
  return allows(viewer, "guests.edit_all") ||
    (allows(viewer, "guests.edit_side") && (viewer.side === guest.side || guest.side === "both")) ||
    (allows(viewer, "guests.edit_own") && !!viewer.contactId && viewer.contactId === guest.addedByContactId);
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
export function whoCan(cap: Capability, contacts: Contact[], policy?: Policy): string {
  const names = contacts.filter((c) => can(roleOf(c), cap, policy)).map((c) => c.name.split(" ")[0]);
  if (!names.length) return "the couple";
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
}

/** Workspace sections a role sees in the navigation (§29.1: hide, don't disable). */
export type Section = "home" | "events" | "vendors" | "guests" | "communications" | "cards" | "stay" | "menu" | "budget" | "checklist" | "documents" | "dayof";
export function visibleSections(role: ActorRole, grants = grantsFor(role)): Section[] {
  if (role === "vendor" || role === "system") return [];
  const s: Section[] = ["home", "events"];
  if (grants.includes("vendors.view")) s.push("vendors");
  s.push("guests");
  if (grants.includes("guests.campaign")) s.push("communications");
  if (grants.includes("cards.create")) s.push("cards");
  if (grants.includes("stay.view")) s.push("stay");
  s.push("menu");
  if (grants.includes("budget.view")) s.push("budget");
  s.push("checklist");
  if (grants.includes("documents.all")) s.push("documents");
  if (grants.includes("dayof.view")) s.push("dayof");
  return s;
}
