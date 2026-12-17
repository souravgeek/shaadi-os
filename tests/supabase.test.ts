import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { supabaseStore } from "@/server/supabase";
import { emptyDB, loadDB, storeInfo, StoreUnavailable, transaction, mutate } from "@/server/store";

const api = vi.fn();
beforeEach(() => {
  vi.stubEnv("SHAADI_STORE", "supabase");
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co/");
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
  vi.stubGlobal("fetch", api);
});

afterEach(() => {
  api.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("uses the server API key and creates the first document only on an empty result", async () => {
  api.mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(Response.json([{ version: 1 }]));
  expect(storeInfo()).toEqual({ backend: "supabase", persistent: true });
  expect((await loadDB()).weddings.length).toBeGreaterThan(0);
  expect(api.mock.calls[0][0]).toBe("https://example.supabase.co/rest/v1/shaadi_store?key=eq.db&select=doc,version");
  expect(api.mock.calls[0][1]).toMatchObject({ method: "GET", cache: "no-store", redirect: "error" });
  expect(api.mock.calls[0][1].headers.apikey).toBe("sb_secret_test");
  expect(api.mock.calls[1][1].method).toBe("POST");
  expect(JSON.parse(api.mock.calls[1][1].body)).toMatchObject({ key: "db", version: 1 });
});

it("replays a stale edit on the current row and preserves concurrent changes", async () => {
  const doc = { ...emptyDB(), seededAt: new Date().toISOString(), secret: "first" };
  api.mockResolvedValueOnce(Response.json([{ version: 4, doc }]))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json([{ version: 5, doc: { ...doc, secret: "changed" } }]))
    .mockResolvedValueOnce(Response.json([{ version: 6 }]));
  await transaction(() => mutate(db => { db.seededAt = "2026-12-17"; }));
  expect(api.mock.calls[1][0]).toContain("key=eq.db&version=eq.4&select=version");
  expect(api.mock.calls[3][0]).toContain("key=eq.db&version=eq.5&select=version");
  expect(api.mock.calls[3][1].method).toBe("PATCH");
  expect(JSON.parse(api.mock.calls[3][1].body)).toMatchObject({ version: 6, doc: { secret: "changed", seededAt: "2026-12-17" } });
});

it("handles a concurrent first insert without overwriting the winner", async () => {
  api.mockResolvedValueOnce(Response.json({ code: "23505" }, { status: 409 }));
  expect(await supabaseStore().save(emptyDB(), null)).toBeNull();
});

it.each([401, 403, 404, 503])("never seeds or switches stores on HTTP %i", async status => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  api.mockResolvedValueOnce(Response.json({ message: "unavailable" }, { status }));
  await expect(loadDB()).rejects.toBeInstanceOf(StoreUnavailable);
  expect(api).toHaveBeenCalledTimes(1);
});

it("rejects a publishable key or an untrusted endpoint before sending credentials", () => {
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co.invalid");
  expect(supabaseStore).toThrow();
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_publishable_test");
  expect(supabaseStore).toThrow();
  expect(api).not.toHaveBeenCalled();
});
