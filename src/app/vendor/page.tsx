import Link from "next/link";
import { readDB } from "@/server/store";
import { categoryById, cityLabel } from "@/domain/config";
import { Chip, Stars } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function VendorPicker({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const db = readDB();
  const leadCount = (id: string) => db.leads.filter((l) => l.vendorId === id).length;
  const withLeads = db.vendors.filter((v) => leadCount(v.id) > 0);
  const results = q ? db.vendors.filter((v) => v.name.toLowerCase().includes(q.toLowerCase())).slice(0, 30) : [];
  const Row = ({ v }: { v: (typeof db.vendors)[number] }) => (
    <li>
      <Link href={`/vendor/${v.id}`} className="card flex items-center gap-3 p-3 hover:border-maroon-500 sm:p-3">
        <span className="text-2xl">{categoryById(v.categoryId)?.icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{v.name}</span>
          <span className="text-xs text-muted">
            {categoryById(v.categoryId)?.label} · {cityLabel(v.city)} · <Stars rating={v.rating} />
          </span>
        </span>
        {leadCount(v.id) > 0 && <Chip tone="brand">{leadCount(v.id)} leads</Chip>}
        {!v.verified && <Chip>Unverified</Chip>}
      </Link>
    </li>
  );
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="font-serif text-3xl font-semibold">Vendor portal</h1>
      <p className="mt-1 text-muted">Demo mode: choose which vendor to sign in as. In production, vendors sign in with phone OTP after verification (GST, PAN, bank account, portfolio).</p>
      <h2 className="mt-6 font-serif text-lg font-semibold">Vendors with leads</h2>
      <ul className="mt-2 space-y-2">
        {withLeads.map((v) => (
          <Row key={v.id} v={v} />
        ))}
      </ul>
      <form className="mt-8 flex gap-2">
        <input name="q" defaultValue={q} className="input" placeholder={`Search all ${db.vendors.length} vendors`} />
        <button className="btn-secondary">Search</button>
      </form>
      <ul className="mt-3 space-y-2">
        {results.map((v) => (
          <Row key={v.id} v={v} />
        ))}
      </ul>
    </main>
  );
}
