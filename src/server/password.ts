import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { BadRequest } from "./errors";
import { mutate, newId, nowISO, readDB } from "./store";
import type { User } from "@/domain/types";

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, hash) => error ? reject(error) : resolve(hash));
  });
}

export async function passwordUser(username: string, password: string, register: boolean): Promise<User> {
  if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username) || username.startsWith("test."))
    throw new BadRequest("Choose a username of 3–40 letters, digits, dots, underscores or hyphens. The test. prefix is reserved.");
  if (password.length > 128 || password.length < 12) throw new BadRequest("Use a password of 12–128 characters.");
  const existing = readDB().passwords?.find(p => p.username === username);
  const salt = existing?.salt ?? randomBytes(24).toString("hex");
  const hash = await derive(password, salt);
  if (register) {
    if (existing) throw new BadRequest("That username is taken. Choose another or sign in.");
    return mutate(db => {
      const now = nowISO();
      const user: User = { id: newId("usr"), createdAt: now, lastSeenAt: now, sessionVersion: 1, memberships: [] };
      db.users.push(user);
      (db.passwords ??= []).push({ username, userId: user.id, salt, hash: hash.toString("hex") });
      return user;
    });
  }
  const user = existing && readDB().users.find(u => u.id === existing.userId);
  if (!existing || !user || !timingSafeEqual(hash, Buffer.from(existing.hash, "hex")))
    throw new BadRequest("Check your username and password.");
  mutate(() => { user.lastSeenAt = nowISO(); });
  return user;
}
