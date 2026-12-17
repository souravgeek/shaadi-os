import type { MemberRole, User } from "./types";

export type PortalRole = NonNullable<User["roleType"]>;
export const portals = {
  couple: "/portal/couple",
  family: "/portal/family",
  planner: "/portal/planner",
  vendor: "/vendor",
} as const satisfies Record<PortalRole, string>;

export function inPortal(portal: PortalRole, role: MemberRole) {
  switch (portal) {
    case "couple": return role === "owner";
    case "family": return role === "family" || role === "primary_contact";
    // A planner can also create and own a plan on behalf of a couple.
    case "planner": return role === "coordinator" || role === "owner";
    case "vendor": return false;
  }
}

export function invitationPath(input: string, origin: string) {
  try {
    const url = new URL(input.trim(), origin);
    if (url.origin === origin && /^\/join\/[\w-]+\.[\w-]+\.[\w-]+$/.test(url.pathname)) return url.pathname;
  } catch { /* Invalid URL */ }
  return null;
}

// Portal selection scopes navigation and entry points only. Private records
// always require separate wedding membership or vendor ownership checks.
export const portalLabels = { couple: "Couple portal", planner: "Planner portal", vendor: "Vendor portal", family: "Family portal" } as const;

export function portalActions(role: PortalRole) {
  return {
    createPlan: role === "couple" || role === "planner",
    joinPlan: role === "family" || role === "planner",
    vendorApplication: role === "vendor",
  };
}
