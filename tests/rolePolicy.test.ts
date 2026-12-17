import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { can, changeGrant, defaultGrants, grantsFor, visibleSections, type Capability } from "@/domain/permissions";
import { guard, startAdminSession, hasAdminSession, type Viewer } from "@/server/access";
import { rolePolicy, saveRolePolicy } from "@/server/rolePolicy";
import { addGuests, addTask, deleteGuest, listGuests, toggleInvite, updateGuest, updateTask } from "@/server/services";
import { mutate, readDB, refreshDemo, resetDB } from "@/server/store";
import { GET, PUT } from "@/app/api/admin/permissions/route";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: (name: string, value: string) => jar.set(name, value), get: (name: string) => jar.has(name) ? { value: jar.get(name) } : undefined }),
}));

const id = "wed_demo_hindu";
const context = { params: Promise.resolve({ id }) };
const api = "http://localhost/api/admin/permissions";
const submit = (value: unknown) => PUT(new Request(api, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(value) }), context);
const family = () => readDB().contacts.find(c => c.weddingId === id && c.name.startsWith("Karan"))!;

describe("workspace role policy", () => {
  beforeEach(() => {
    resetDB();
    jar.clear();
    vi.stubEnv("ADMIN_EMAILS", "");
    vi.stubEnv("ADMIN_KEY", "test-only");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("makes changes only for authenticated admins, never a demo persona", async () => {
    jar.set("persona", "admin");
    expect((await GET(new Request(api), context)).status).toBe(403);
    expect((await submit(rolePolicy())).status).toBe(403);
    expect(rolePolicy().revision).toBe(0);
    await startAdminSession("test-only");
    const policy = rolePolicy();
    policy.grants.family.push("budget.view");
    expect((await submit(policy)).status).toBe(200);
    expect((await (await GET(new Request(api), context)).json()).revision).toBe(1);
    expect(readDB().audit.at(-1)?.detail).toContain("family +budget.view");
    expect((await submit(policy)).status).toBe(400);
  });

  it("rejects forged and expired administrator sessions without storing the key", async () => {
    expect(await startAdminSession("wrong")).toBe(false);
    await startAdminSession("test-only");
    const signed = jar.get("adm")!;
    expect(signed).not.toContain("test-only");
    expect(await hasAdminSession()).toBe(true);
    jar.set("adm", "0" + signed);
    expect(await hasAdminSession()).toBe(false);
    jar.set("adm", signed);
    const clock = vi.spyOn(Date, "now").mockReturnValue(Number(signed.split(".")[0]) + 1);
    try { expect(await hasAdminSession()).toBe(false); }
    finally { clock.mockRestore(); }
  });

  it("resolves grants on each request and preserves them across demo resets", async () => {
    jar.set("persona", family().id);
    await expect(guard(id, "budget.view")).rejects.toThrow(/role/);
    const grants = defaultGrants();
    grants.family = changeGrant(grants.family, "budget.edit", true);
    const saved = saveRolePolicy({ revision: 0, grants });
    const user = await guard(id, "budget.edit");
    expect(visibleSections(user.role, user.permissions)).toContain("budget");
    mutate(db => refreshDemo(db));
    expect(rolePolicy()).toEqual(saved);
    jar.set("persona", family().id);
    await expect(guard(id, "budget.view")).resolves.toMatchObject({ role: "family" });
    saveRolePolicy({ revision: 1, grants: defaultGrants() });
    await expect(guard(id, "budget.edit")).rejects.toThrow(/role/);
  });

  it("checks dependent permissions in both directions and rejects inconsistent input", () => {
    const enabled = changeGrant([], "vendors.accept", true);
    expect(enabled).toEqual(expect.arrayContaining(["budget.view", "vendors.view", "vendors.shortlist", "vendors.share"]));
    expect(changeGrant(enabled, "vendors.view", false)).toEqual(["budget.view"]);
    const grants = defaultGrants();
    grants.family.push("vendors.accept");
    expect(() => saveRolePolicy({ revision: 0, grants })).toThrow(/prerequisite/);
  });

  it("rejects protected roles, owner settings, privileged payment actions and unknown keys", () => {
    for (const cap of ["settings", "payments.pay", "payments.approve", "invented"]) {
      const grants = defaultGrants();
      grants.family.push("budget.view", cap as Capability);
      expect(() => saveRolePolicy({ revision: 0, grants })).toThrow();
    }
    const bad = { ...defaultGrants(), owner: [] };
    expect(() => saveRolePolicy({ revision: 0, grants: bad })).toThrow();
    expect(can("owner", "settings", rolePolicy())).toBe(true);
    expect(grantsFor("vendor", rolePolicy())).toEqual([]);
    expect(visibleSections("vendor")).toEqual([]);
    expect(rolePolicy().revision).toBe(0);
  });

  it("applies guest scope to updates, deletes and household invitation changes", async () => {
    jar.set("persona", family().id);
    const viewer = await guard(id);
    const other = listGuests(id).guests.find(g => g.addedByContactId !== viewer.contactId && g.group)!;
    const eventId = readDB().events.find(e => e.weddingId === id)!.id;
    expect(() => toggleInvite(id, { eventId, group: other.group, invited: false }, viewer)).toThrow(/invitations/);
    const g = addGuests(id, [{ name: "My guest" }], viewer).added[0];
    toggleInvite(id, { eventId, guestId: g.id, invited: false }, viewer);
    const revoked: Viewer = { ...viewer, permissions: [] };
    expect(() => updateGuest(id, g.id, { name: "Changed" }, revoked)).toThrow();
    expect(() => deleteGuest(id, g.id, revoked)).toThrow();
    expect(() => toggleInvite(id, { eventId, guestId: g.id, invited: true }, revoked)).toThrow();
  });

  it("protects personal tasks from reassignment and blocks edits after revocation", async () => {
    jar.set("persona", family().id);
    const viewer = await guard(id);
    const task = addTask(id, { title: "Handle pickup" }, viewer);
    expect(task.ownerContactId).toBe(viewer.contactId);
    expect(() => addTask(id, { title: "Delegate", ownerContactId: "someone" }, viewer)).toThrow();
    expect(() => updateTask(task.id, { ownerContactId: "someone" }, viewer)).toThrow();
    expect(() => updateTask(task.id, { status: "done" }, { ...viewer, permissions: [] })).toThrow();
    expect(updateTask(task.id, { status: "done" }, viewer).status).toBe("done");
  });

  it("keeps support read-only even for a capability visible in support navigation", async () => {
    jar.set("persona", "admin");
    await expect(guard(id, "budget.view")).rejects.toThrow(/read-only/);
    await expect(guard(id, "tasks.own")).rejects.toThrow(/read-only/);
  });
});
