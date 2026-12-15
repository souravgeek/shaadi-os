import crypto from "node:crypto";

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

export function nowISO(): string {
  return new Date().toISOString();
}
