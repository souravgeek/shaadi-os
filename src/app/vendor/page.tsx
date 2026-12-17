import { redirect } from "next/navigation";
import { testAccount } from "@/server/testAccounts";
import Link from "next/link";
import { categoryById, cityLabel, VENDOR_CATEGORIES } from "@/domain/config";
import { Icon } from "@/components/Icon";
import { statusLabel } from "@/domain/vendorApplication";
import { myApplication, vendorAccess } from "@/server/vendorApplications";
import { Chip, Stars } from "@/components/ui";
import { PublicHeader } from "@/components/shell/PublicHeader";
import { loadDB, readDB } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function VendorPicker({ searchParams }: { searchParams: Promise<{ q?: string; c?: string }> }) {
  const { q, c } = await searchParams;
  await loadDB();
  const db = readDB();
  if ((await testAccount())?.portal === "vendor") {
    const booking = db.bookings.find(b => b.weddingId === "wed_demo_hindu");
    if (booking) redirect("/vendor/" + booking.vendorId);
  }
  const application = myApplication(await vendorAccess());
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
      <PublicHeader context="vendor" />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <section className="rounded-[18px] bg-maroon-700 p-6 text-ivory sm:p-9">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-marigold-100"><Icon name="flower" size={19} /> Vendor portal</div>
          <h1 className="mt-5 max-w-xl font-serif text-4xl leading-tight tracking-tight sm:text-5xl [overflow-wrap:anywhere]">{application ? application.profile.business : "Meet couples planning weddings in your city."}</h1>
          <p className="mt-4 max-w-xl text-maroon-100">{application ? `Application status · ${statusLabel[application.status]}` : "Show your work, set your prices and block booked dates. Once approved, your listing appears in wedding plans that match your services."}</p>
          <Link className="btn-secondary mt-6 min-h-11" href="/vendor/onboarding">{application ? "Manage application" : "List your business"}<Icon name="arrow" /></Link>
        </section>
        <h2 className="mt-9 font-serif text-2xl">Explore the sample portal</h2>
        <p className="mt-2 text-sm text-muted">Try a lead, quote, booking or payout with a fictional vendor. Sample activity stays separate from your application.</p>
        <h3 className="mt-6 font-serif text-lg">Sample vendors with leads</h3>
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
