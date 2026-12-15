/** ₹ formatting in the Indian system: 4,50,000 → "₹4.5 L", 1,20,00,000 → "₹1.2 Cr". */
export function inrShort(n: number | undefined): string {
  if (n === undefined || Number.isNaN(n)) return "—";
  const sign = n < 0 ? "−" : "";
  const a = Math.abs(n);
  if (a >= 1e7) return `${sign}₹${trim(a / 1e7)} Cr`;
  if (a >= 1e5) return `${sign}₹${trim(a / 1e5)} L`;
  if (a >= 1e3) return `${sign}₹${trim(a / 1e3)}k`;
  return `${sign}₹${a}`;
}
const trim = (x: number) => (x >= 100 ? x.toFixed(0) : x.toFixed(x >= 10 ? 1 : 2)).replace(/\.?0+$/, "");

export function inr(n: number | undefined): string {
  if (n === undefined || Number.isNaN(n)) return "—";
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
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
