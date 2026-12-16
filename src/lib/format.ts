/**
 * One money rule (Part A §1.2): full Indian grouping (₹4,04,150) in tables and payments;
 * abbreviated lakh and crore (₹45 L) only in summary tiles. Never "k".
 */
export function inrShort(n: number | undefined): string {
  if (n === undefined || Number.isNaN(n)) return "—";
  const sign = n < 0 ? "−" : "";
  const a = Math.abs(n);
  if (a >= 1e7) return `${sign}₹${trim(a / 1e7)} Cr`;
  if (a >= 1e5) return `${sign}₹${trim(a / 1e5)} L`;
  return `${sign}₹${Math.round(a).toLocaleString("en-IN")}`;
}
const trim = (x: number) => (x >= 100 ? x.toFixed(0) : x.toFixed(x >= 10 ? 1 : 2)).replace(/\.?0+$/, "");

export function inr(n: number | undefined): string {
  if (n === undefined || Number.isNaN(n)) return "—";
  return `${n < 0 ? "−" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;
}

/** "1 caterer", "3 caterers": pass the singular and plural forms from config. */
export function plural(n: number, singular: string, pluralForm?: string) {
  return `${n.toLocaleString("en-IN")} ${n === 1 ? singular : (pluralForm ?? `${singular}s`)}`;
}

/** One city-name formatter: "gurgaon" → "Gurgaon", "jim_corbett" → "Jim Corbett". */
export function titleCity(id?: string) {
  if (!id) return "—";
  return id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function fmtDay(d?: string) {
  if (!d) return "Date pending";
  return new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

export function fmtDate(d?: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  if (!d) return "Date TBD";
  return new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString("en-IN", opts);
}

export function relTime(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  const abs = Math.abs(diff);
  const fut = diff < 0;
  const f = (v: number, u: string) => (fut ? `in ${v}${u}` : `${v}${u} ago`);
  if (abs < 60) return "just now";
  if (abs < 3600) return f(Math.round(abs / 60), "m");
  if (abs < 86400) return f(Math.round(abs / 3600), "h");
  return f(Math.round(abs / 86400), "d");
}

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
