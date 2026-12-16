import type { Guest, Side } from "./types";

/** Minimal CSV parser: quoted fields, commas, tabs (pasted from Excel or WhatsApp). */
export function parseTable(text: string): string[][] {
  const delim = text.includes("\t") && !text.split("\n")[0].includes(",") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) row.push(cell.trim()), (cell = "");
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((c) => c)) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c)) rows.push(row);
  return rows;
}

const ALIASES: Record<string, string[]> = {
  name: ["name", "guest", "guest name", "full name"],
  phone: ["phone", "mobile", "whatsapp", "number", "phone number"],
  side: ["side", "bride/groom"],
  household: ["household", "family", "group"],
  city: ["city", "from"],
  relation: ["relation", "relationship"],
  plusOnes: ["plus ones", "plus-ones", "+1", "extra", "family members"],
  dietary: ["diet", "dietary", "food"],
  stay: ["stay", "needs stay", "hotel"],
};

/** Map header cells to our fields (the column mapper's default guess). */
export function guessColumns(header: string[]): Record<string, number> {
  const map: Record<string, number> = {};
  header.forEach((h, i) => {
    const k = h.toLowerCase().trim();
    for (const [field, names] of Object.entries(ALIASES)) if (names.includes(k) && map[field] === undefined) map[field] = i;
  });
  return map;
}

export const normPhone = (p?: string) => (p ? p.replace(/\D/g, "").slice(-10) : "");
const normName = (n: string) => n.toLowerCase().replace(/[^a-zऀ-ॿ ]/g, "").replace(/\s+/g, " ").trim();

export interface ImportRow { row: number; guest: Partial<Guest>; duplicateOf?: string; reason?: string }

/**
 * Turn rows into guests and flag duplicates: same phone number, or the same name in the same
 * household, either already on the list or earlier in the file (Part A §5.3).
 */
export function prepareImport(rows: string[][], existing: Guest[], defaultSide: Side = "bride"): ImportRow[] {
  if (!rows.length) return [];
  const cols = guessColumns(rows[0]);
  const hasHeader = cols.name !== undefined;
  const body = hasHeader ? rows.slice(1) : rows;
  const c = hasHeader ? cols : { name: 0, phone: 1, household: 2, side: 3 };
  const seenPhones = new Map(existing.filter((g) => g.phone).map((g) => [normPhone(g.phone), g.name]));
  const seenNames = new Map(existing.map((g) => [`${normName(g.name)}|${(g.group ?? "").toLowerCase()}`, g.name]));
  return body.map((r, i) => {
    const get = (f: string) => (c[f as keyof typeof c] !== undefined ? r[c[f as keyof typeof c]!] : undefined);
    const name = (get("name") ?? "").trim();
    const sideRaw = (get("side") ?? "").toLowerCase();
    const side: Side = sideRaw.startsWith("g") ? "groom" : sideRaw.startsWith("bo") ? "both" : sideRaw.startsWith("b") ? "bride" : defaultSide;
    const household = get("household") || (name.split(" ").slice(-1)[0] ? `${name.split(" ").slice(-1)[0]} family` : undefined);
    const guest: Partial<Guest> = {
      name,
      phone: get("phone") || undefined,
      side,
      group: household,
      city: get("city") || undefined,
      relation: get("relation") || undefined,
      plusOnes: Math.max(0, Number(get("plusOnes")) || 0),
      dietary: (get("dietary") || "").toLowerCase().replace("-", "_") || undefined,
      needsStay: /^(y|yes|true|1)$/i.test(get("stay") ?? ""),
    };
    const out: ImportRow = { row: i + (hasHeader ? 2 : 1), guest };
    if (!name) return { ...out, reason: "No name" };
    const ph = normPhone(guest.phone);
    const nameKey = `${normName(name)}|${(household ?? "").toLowerCase()}`;
    if (ph && seenPhones.has(ph)) out.duplicateOf = seenPhones.get(ph);
    else if (seenNames.has(nameKey)) out.duplicateOf = seenNames.get(nameKey);
    if (ph) seenPhones.set(ph, name);
    seenNames.set(nameKey, name);
    return out;
  });
}
