import Link from "next/link";
import { categoryById, cityLabel, VENDOR_CATEGORIES } from "@/domain/config";
import { Chip, Stars } from "@/components/ui";
import { PublicHeader } from "@/components/shell/PublicHeader";
import { loadDB, readDB } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function VendorPicker({ searchParams }: { searchParams: Promise<{ q?: string; c?: string }> }) {
  const { q, c } = await searchParams;
  await loadDB();
  const db = readDB();
  const demoLeads = db.leads.filter((l) => l.weddingId.startsWith("wed_demo"));
  const leadCount = (id: string) => demoLeads.filter((l) => l.vendorId === id).length;
  const withLeads = db.vendors.filter((v) => leadCount(v.id) > 0);
  const results = q || c ? db.vendors.filter((v) => (!q || v.name.toLowerCase().includes(q.toLowerCase())) && (!c || v.categoryId === c)).slice(0, 40) : [];
  const Row = ({ v }: { v: (typeof db.vendors)[number] }) => (
    <li>
      <Link href={`/vendor/${v.id}`} className="flex items-center gap-3 border-b border-rule py-3 hover:bg-rule/40">
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{v.name}</span>
          <span className="text-xs text-muted">{categoryById(v.categoryId)?.singular} · {cityLabel(v.city)} · <Stars rating={v.rating} /> (sample rating)</span>
        </span>
        {leadCount(v.id) > 0 && <Chip tone="brand">{leadCount(v.id)} leads</Chip>}
        {!v.verified && <Chip>Not yet verified</Chip>}
      </Link>
    </li>
  );
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="font-serif text-4xl">Vendor portal</h1>
        <p className="mt-2 text-muted">This is a sample: every vendor here is synthetic, so you can see the vendor side of a lead, quote, booking and payout. Real vendors will sign up with phone OTP and go through verification (GST, PAN, bank account, portfolio) before they receive leads.</p>
        <h2 className="mt-8 font-serif text-xl">Sample vendors with leads</h2>
        <ul className="mt-2">{withLeads.map((v) => <Row key={v.id} v={v} />)}</ul>
        <h2 className="mt-8 font-serif text-xl">Every category</h2>
        <div className="mt-2 flex flex-wrap gap-1.5">{VENDOR_CATEGORIES.map((x) => <Link key={x.id} href={`/vendor?c=${x.id}`} className={`chip border px-3 py-1 ${c === x.id ? "border-ink bg-ink text-ivory" : "border-line"}`}>{x.singular}</Link>)}</div>
        <form className="mt-4 flex gap-2">
          <input name="q" defaultValue={q} className="input" placeholder={`Search ${db.vendors.length} sample vendors by name`} />
          {c && <input type="hidden" name="c" value={c} />}
          <button className="btn-secondary">Search</button>
        </form>
        <ul className="mt-3">{results.map((v) => <Row key={v.id} v={v} />)}</ul>
      </main>
    </>
  );
}
