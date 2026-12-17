import { createHmac } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { passwordUser } from "@/server/password";
import { readDB, resetDB, transaction } from "@/server/store";
import { identities, testLogin } from "@/server/testAccounts";

afterEach(() => vi.unstubAllEnvs());

it("stores a salted password outside the profile and authenticates only the right password", async () => {
  resetDB();
  const pass = "a test phrase for signing in";
  const user = await transaction(() => passwordUser("tanya", pass, true));
  expect(JSON.stringify(readDB())).not.toContain(pass);
  expect(user).not.toHaveProperty("hash");
  expect((await transaction(() => passwordUser("tanya", pass, false))).id).toBe(user.id);
  await expect(transaction(() => passwordUser("tanya", pass + "!", false))).rejects.toThrow(/Check/);
  await expect(transaction(() => passwordUser("tanya", pass, true))).rejects.toThrow(/taken/);
  await expect(passwordUser("test.admin", pass, true)).rejects.toThrow(/reserved/);
});

it("disables test access by default and binds each test credential to its role", () => {
  const key = "local-test-only-".repeat(3);
  for (const login of Object.keys(identities)) {
    const pw = createHmac("sha256", key).update("password:" + login).digest("base64url").slice(0, 20);
    vi.stubEnv("SHAADI_TEST_KEY", "");
    expect(testLogin(login, pw)).toBeNull();
    vi.stubEnv("SHAADI_TEST_KEY", key);
    expect(testLogin(login, pw)).toBe(login);
    expect(testLogin(login === "test.admin" ? "test.family" : "test.admin", pw)).toBeNull();
  }
});
