import Link from "next/link";
import { notFound } from "next/navigation";
import { VENDOR_CATEGORIES, categoryById } from "@/domain/config";
import { bucketForCategory, plannedAmount } from "@/domain/budget";
import { LEAD_LABELS, slaBreached } from "@/domain/leads";
import { listQuotes, readRouting, searchVendors, weddingState } from "@/server/services";
import { DecisionBar } from "@/components/vendors/DecisionBar";
import { VendorDiscovery } from "@/components/vendors/VendorDiscovery";
import { AcceptQuote } from "@/components/vendors/AcceptQuote";
import { Chip } from "@/components/ui";
import { SimulateButton } from "@/components/SimulateButton";
import { cx, fmtDate, inr, inrShort, relTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function CategoryPage({ params }: { params: Promise<{ id: string; category: string }> }) {
  const { id, category } = await params;
  const cat = categoryById(category);
  if (!cat) notFound();
  const s = weddingState(id);
  const w = s.wedding;

  const applicable = s.progress.applicable;
  const others = VENDOR_CATEGORIES.filter((c) => !applicable.includes(c.id));
  const finalized = new Set(s.progress.finalized);
  const looking = new Set(s.decisions.filter((d) => d.decision === "looking").map((d) => d.categoryId));

  const planned = plannedAmount(w.totalBudget, w.budgetSplit[bucketForCategory(category)] ?? 0);
  const relevantEvents = s.events.filter((e) => e.enabled && e.vendorCategories.includes(category));
  const guests = Math.max(0, ...relevantEvents.map((e) => e.guestsBride + e.guestsGroom), s.peakGuests ? 0 : 200) || s.peakGuests;
  const tradition = w.traditionIds.filter((t) => t === "hindu" || t === "muslim").join(",");
  const halal = s.events.some((e) => e.enabled && e.food.includes("halal"));
  const initial = searchVendors({ category, city: w.weddingCity, guests, budget: planned, tradition: category === "officiant" ? tradition : undefined, food: category === "caterer" && halal ? "halal" : undefined });

  const decision = s.decisions.find((d) => d.categoryId === category);
  const booking = s.bookings.find((b) => b.categoryId === category && b.status !== "cancelled");
  const leads = s.leads.filter((l) => l.categoryId === category);
  const quotes = listQuotes({ weddingId: id });
  const now = new Date().toISOString();
  const routedContactId = readRouting(id, category);

  return (
    <div className="space-y-5">
      {/* Category tabs */}
      <nav className="-mx-4 overflow-x-auto px-4 pb-1" aria-label="Vendor categories">
        <div className="flex gap-1.5">
          {[...applicable.map((c) => categoryById(c)!), ...others].map((c, i) => (
            <Link
              key={c.id}
              href={`/w/${id}/vendors/${c.id}`}
              className={cx(
                "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm",
                c.id === category ? "border-maroon-600 bg-maroon-600 text-white" : "border-line bg-paper hover:border-maroon-500",
                i === applicable.length && "ml-3",
              )}
            >
              <span>{c.icon}</span>
              {c.label}
              {finalized.has(c.id) ? <span className={c.id === category ? "text-white" : "text-henna-600"}>✓</span> : looking.has(c.id) ? <span className="h-1.5 w-1.5 rounded-full bg-marigold-500" /> : null}
            </Link>
          ))}
        </div>
      </nav>

      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-serif text-2xl font-semibold">
            {cat.icon} {cat.label}
          </h1>
          <p className="text-sm text-muted">
            Budget for {cat.bucket.replace("_", " ")}: {inrShort(planned)} · needed for {relevantEvents.map((e) => e.name).join(", ") || "no enabled events"} · book by {cat.leadTimeDays} days before
          </p>
        </div>
        <SimulateButton weddingId={id} />
      </header>

      {/* 1. Final decision bar */}
      <DecisionBar weddingId={id} categoryId={category} decision={decision} booking={booking ? { vendorName: booking.vendor?.name ?? "", contractAmount: booking.contractAmount, milestones: booking.milestones } : undefined} />

      {/* Leads in this category */}
      {leads.length > 0 && (
        <section className="card">
          <h2 className="font-serif text-lg font-semibold">Your requests</h2>
          <ul className="mt-3 divide-y divide-line">
            {leads.map((l) => {
              const q = quotes.filter((x) => x.leadId === l.id);
              const late = slaBreached(l, now);
              return (
                <li key={l.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{l.vendor?.name}</span>
                    <Chip tone={l.status === "booked" ? "good" : l.status === "lost" ? "neutral" : "brand"}>{LEAD_LABELS[l.status]}</Chip>
                    {late && <Chip tone="risk">No callback in 24h</Chip>}
                    <span className="ml-auto text-xs text-muted">shared {relTime(l.createdAt)}</span>
                  </div>
                  <LeadTimeline status={l.status} />
                  {q.map((quote) => (
                    <div key={quote.id} className="mt-2 rounded-xl bg-ivory p-3 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">Quote {inr(quote.totals.total)}</span>
                        <span className="text-xs text-muted">
                          incl. {quote.gstPct}% GST · valid till {fmtDate(quote.validUntil)}
                        </span>
                        <Chip tone={quote.status === "accepted" ? "good" : quote.status === "declined" ? "neutral" : "info"}>{quote.status}</Chip>
                      </div>
                      <ul className="mt-1 text-xs text-muted">
                        {quote.items.map((it, i) => (
                          <li key={i}>
                            {it.label}: {it.qty} × {inr(it.unitPrice)}
                          </li>
                        ))}
                      </ul>
                      {quote.totals.total > planned && <p className="mt-1 text-xs text-warn-600">This is {inrShort(quote.totals.total - planned)} over your {cat.bucket.replace("_", " ")} budget.</p>}
                      {quote.status === "sent" && <AcceptQuote quoteId={quote.id} vendorName={l.vendor?.name ?? ""} total={quote.totals.total} />}
                    </div>
                  ))}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* 2 + 3. Discovery and lead flow */}
      <VendorDiscovery
        weddingId={id}
        category={cat}
        city={w.weddingCity}
        mainDate={w.mainDate}
        guests={guests}
        planned={planned}
        initial={initial}
        events={relevantEvents.map((e) => ({ id: e.id, name: e.name, date: e.date, guests: e.guestsBride + e.guestsGroom }))}
        contacts={s.contacts.map((c) => ({ id: c.id, name: c.name, isPrimary: c.isPrimary, relation: c.relation }))}
        defaultContactId={routedContactId}
        openLeadVendorIds={leads.filter((l) => l.status !== "lost" && l.status !== "booked").map((l) => l.vendorId)}
        tradition={category === "officiant" ? tradition : undefined}
        defaultFood={category === "caterer" && halal ? "halal" : undefined}
      />
    </div>
  );
}

const STEPS = ["sent", "seen", "called", "quote_shared", "site_visit", "shortlisted", "booked"] as const;
function LeadTimeline({ status }: { status: string }) {
  const idx = STEPS.indexOf(status as (typeof STEPS)[number]);
  return (
    <ol className="mt-2 flex flex-wrap gap-1 text-[11px]">
      {STEPS.map((st, i) => (
        <li key={st} className={cx("rounded-full px-2 py-0.5", status === "lost" ? "bg-line text-muted" : i <= idx ? "bg-maroon-600 text-white" : "bg-maroon-50 text-muted")}>
          {LEAD_LABELS[st]}
        </li>
      ))}
    </ol>
  );
}
