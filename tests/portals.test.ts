import { describe, expect, it } from "vitest";
import { inPortal, invitationPath, portalActions, portals } from "../src/domain/portals";

describe("portal routing", () => {
  it("has a distinct destination for every selection", () => {
    expect(new Set(Object.values(portals)).size).toBe(4);
  });
  it("keeps setup, invitation and supplier actions separate", () => {
    expect(portalActions("couple")).toEqual({ createPlan: true, joinPlan: false, vendorApplication: false });
    expect(portalActions("planner")).toEqual({ createPlan: true, joinPlan: true, vendorApplication: false });
    expect(portalActions("family")).toEqual({ createPlan: false, joinPlan: true, vendorApplication: false });
    expect(portalActions("vendor")).toEqual({ createPlan: false, joinPlan: false, vendorApplication: true });
  });
  it("groups plans by actual membership", () => {
    const roles = ["owner", "coordinator", "family", "primary_contact"] as const;
    expect(roles.filter(r => inPortal("family",r))).toEqual(["family","primary_contact"]);
    expect(roles.filter(r => inPortal("planner",r))).toEqual(["owner","coordinator"]);
    expect(roles.filter(r => inPortal("couple",r))).toEqual(["owner"]);
    expect(roles.filter(r => inPortal("vendor",r))).toEqual([]);
  });
  it("accepts only local personal invitations", () => {
    const origin = "https://example.com";
    const path = "/join/wed_a.contact-b.secret";
    expect(invitationPath(origin + path, origin)).toBe(path);
    expect(invitationPath(path, origin)).toBe(path);
    for (const bad of ["//evil.example" + path, "/admin", "/join/bad", "javascript:alert(1)"])
      expect(invitationPath(bad, origin)).toBeNull();
  });
});
