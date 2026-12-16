import { beforeAll, describe, expect, it } from "vitest";

let auth: typeof import("@/server/auth");
let store: typeof import("@/server/store");

beforeAll(async () => {
  process.env.SHAADI_OTP_DEV = "1";
  store = await import("@/server/store");
  auth = await import("@/server/auth");
  store.resetDB();
});

describe("phone numbers", () => {
  it("normalises Indian mobiles and keeps international numbers with +", () => {
    expect(auth.normalisePhone("98100 00000")).toBe("+919810000000");
    expect(auth.normalisePhone("+91 98100-00000")).toBe("+919810000000");
    expect(auth.normalisePhone("919810000000")).toBe("+919810000000");
    expect(auth.normalisePhone("+971 50 123 4567")).toBe("+971501234567");
    expect(auth.normalisePhone("12345")).toBeNull();
    expect(auth.normalisePhone("5810000000")).toBeNull();
  });
});

describe("one-time codes", () => {
  it("codes are stored hashed, wrong tries count, and the limit holds", async () => {
    const r = await auth.startOtp("9810000001");
    expect(r.devCode).toMatch(/^\d{6}$/);
    expect(JSON.stringify(store.readDB().otps)).not.toContain(r.devCode!);
    const wrong = r.devCode === "000000" ? "111111" : "000000";
    const bad = auth.verifyOtp("9810000001", wrong);
    expect(bad.ok).toBe(false);
    expect(store.readDB().otps[0].attempts).toBe(1); // the failed try was saved
    await expect(auth.startOtp("9810000001")).rejects.toThrow(/wait/i); // resend timer
    for (let i = 0; i < 4; i++) auth.verifyOtp("9810000001", wrong);
    const locked = auth.verifyOtp("9810000001", r.devCode!);
    expect(locked.ok).toBe(false);
    if (!locked.ok) expect(locked.error).toMatch(/Too many/);
  });
  it("the right code works once", async () => {
    const r = await auth.startOtp("9810000002");
    expect(auth.verifyOtp("9810000002", r.devCode!)).toEqual({ ok: true, phone: "+919810000002" });
    expect(auth.verifyOtp("9810000002", r.devCode!).ok).toBe(false);
  });
  it("dev codes are never offered on Netlify", async () => {
    expect(auth.authConfig().devPhone).toBe(true);
    process.env.CONTEXT = "production";
    expect(auth.authConfig()).toMatchObject({ devPhone: false, phone: false });
    await expect(auth.startOtp("9810000009")).rejects.toThrow(/isn't switched on/);
    delete process.env.CONTEXT;
  });
});

describe("accounts", () => {
  it("creates, signs in again, links a second method, and refuses someone else's number", () => {
    const a = auth.signInWith({ phone: "+919810000003" }, null);
    expect(auth.signInWith({ phone: "+919810000003" }, null).id).toBe(a.id);
    const linked = auth.signInWith({ googleSub: "g-1", email: "a@example.com", name: "Asha" }, a);
    expect(linked.id).toBe(a.id);
    expect(linked.googleSub).toBe("g-1");
    expect(auth.signInWith({ googleSub: "g-1" }, null).id).toBe(a.id);
    const b = auth.signInWith({ phone: "+919810000004" }, null);
    expect(() => auth.signInWith({ phone: "+919810000003" }, b)).toThrow(/another account/);
  });
  it("memberships make a wedding part of the account; post-login routing follows the decision tree", () => {
    const u = auth.signInWith({ phone: "+919810000005" }, null);
    expect(auth.landingFor(u)).toBe("/account/welcome");
    store.mutate((db) => (db.users.find((x) => x.id === u.id)!.consentAt = new Date().toISOString()));
    auth.addMembership(u.id, { weddingId: "wed_demo_hindu", kind: "owner" });
    const fresh = store.readDB().users.find((x) => x.id === u.id)!;
    expect(auth.landingFor(fresh)).toBe("/w/wed_demo_hindu");
    expect(auth.landingFor(fresh, "/w/x/guests")).toBe("/w/x/guests");
    expect(auth.landingFor(fresh, "//evil.example")).toBe("/w/wed_demo_hindu");
  });
});
