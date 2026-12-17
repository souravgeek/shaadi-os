import { afterEach, expect, it, vi } from "vitest";

const { read, write } = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }));
vi.mock("@netlify/blobs", () => ({
  getStore: () => ({ getWithMetadata: read, setJSON: write }),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
  read.mockReset();
  write.mockReset();
});

it("stops waiting on a stalled read, refuses writes and recovers on the next request", async () => {
  vi.stubEnv("SHAADI_STORE", "netlify");
  vi.spyOn(console, "error").mockImplementation(() => {});
  const store = await import("@/server/store");
  vi.useFakeTimers();
  read.mockImplementationOnce(() => new Promise(() => {}));
  const action = vi.fn();
  const failure = expect(store.transaction(action)).rejects.toBeInstanceOf(store.StoreUnavailable);
  await vi.advanceTimersByTimeAsync(6001);
  await failure;
  expect(action).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
  read.mockResolvedValueOnce({ data: { ...store.emptyDB(), seededAt: new Date().toISOString(), secret: "existing" }, etag: "1" });
  expect((await store.loadDB()).secret).toBe("existing");
  expect(write).not.toHaveBeenCalled();
});

it("serves public planning options without opening wedding storage", async () => {
  vi.stubEnv("SHAADI_STORE", "netlify");
  const { GET } = await import("@/app/api/config/route");
  const response = GET();
  expect(response.status).toBe(200);
  expect((await response.json()).traditions.length).toBeGreaterThan(0);
  expect(read).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});
