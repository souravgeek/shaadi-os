import Link from "next/link";
import { testAccount } from "@/server/testAccounts";
import { notFound } from "next/navigation";
import { NotFound, vendorDashboard } from "@/server/services";
import { categoryById, cityLabel, MARKETPLACE } from "@/domain/config";
import { availableActions } from "@/domain/payments";
import { LEAD_LABELS, maskPhone, slaBreached } from "@/domain/leads";
import { defaultQuoteLines } from "@/domain/vendors";
import { LeadActions } from "@/components/vendor/LeadActions";
import { QuoteBuilder } from "@/components/vendor/QuoteBuilder";
import { RequestPayment } from "@/components/vendor/RequestPayment";
import { PaymentActions } from "@/components/budget/PaymentActions";
import { Chip, SectionTitle, Stars } from "@/components/ui";
import { fmtDate, inr, inrShort, relTime } from "@/lib/format";
import { PublicHeader } from "@/components/shell/PublicHeader";
import { loadDB } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function VendorPortal({ params }: { params: Promise<{ vendorId: string }> }) {
  const { vendorId } = await params;
  await loadDB();
  let d;
  try {
    d = vendorDashboard(vendorId);
  } catch (e) {
    if (e instanceof NotFound) notFound();
    throw e;
  }
  const { vendor, bookings, payouts } = d;
  // Sample vendors only ever see leads from the sample weddings (Part D §29.5 test 55).
  const leads = d.leads.filter((l) => l.weddingId.startsWith("wed_demo"));
  const now = new Date().toISOString();
  const open = leads.filter((l) => l.status !== "booked" && l.status !== "lost");
  const responded = leads.filter((l) => l.history.some((h) => ["called", "quote_shared", "site_visit", "shortlisted", "booked"].includes(h.to)));
  const onTime = responded.filter((l) => !slaBreached({ ...l, status: "called" }, now)).length;
  const booked = leads.filter((l) => l.status === "booked").length;
  const upcoming = vendor.blockedDates.filter((x) => x >= now.slice(0, 10)).sort().slice(0, 12);

  return (
    <>
    <PublicHeader context="vendor" />
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      {(await testAccount())?.portal === "vendor" && <Link href="/vendor/onboarding" className="btn-secondary mb-3">Manage my listing</Link>}
      <p className="rounded-[6px] border border-warn-600/30 bg-warn-100 px-3 py-2 text-sm text-warn-600">Sample vendor portal in test mode: no payout will happen. Amounts below are simulated and every statement is marked TEST.</p>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Vendor portal · {categoryById(vendor.categoryId)?.label}</p>
          <h1 className="font-serif text-3xl font-semibold">{vendor.name}</h1>
          <p className="text-sm text-muted">
            {cityLabel(vendor.city)} · <Stars rating={vendor.rating} count={vendor.reviewCount} /> · {vendor.verified ? "Verified (sample)" : "Verification pending"}
          </p>
        </div>
        <div className="grid grid-cols-4 gap-2 text-center">
          {[
            ["Open leads", open.length],
            ["Answered within 24h", responded.length ? `${Math.round((onTime / responded.length) * 100)}%` : "—"],
            ["Converted", leads.length ? `${Math.round((booked / leads.length) * 100)}%` : "—"],
            ["Paid out", inrShort(payouts.reduce((s, p) => s + (p.payout?.net ?? 0), 0))],
          ].map(([l, v]) => (
            <div key={l as string} className="rounded-xl bg-paper px-3 py-2 shadow-sm">
              <div className="font-serif text-lg font-semibold">{v}</div>
              <div className="text-[11px] text-muted">{l}</div>
            </div>
          ))}
        </div>
      </header>

      {!vendor.verified && <p className="rounded-lg bg-warn-100 px-3 py-2 text-sm text-warn-600">Your profile is awaiting verification. Couples can see you but cannot share their contact until an admin verifies your GST, PAN and bank details.</p>}

      <section>
        <SectionTitle title="Lead inbox" sub="Every lead comes with the couple's budget, date and guest count. Call back within 24 hours to keep your response score." />
        {!leads.length && <p className="text-sm text-muted">No leads yet.</p>}
        <ul className="space-y-3">
          {leads.map((l) => {
            const late = slaBreached(l, now);
            const revealed = l.status !== "sent";
            return (
              <li key={l.id} className="card">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif text-lg font-semibold">
                        {l.wedding?.coupleNames.bride} &amp; {l.wedding?.coupleNames.groom}
                      </span>
                      <Chip tone={l.status === "booked" ? "good" : "brand"}>{LEAD_LABELS[l.status]}</Chip>
                      {l.status === "sent" && <Chip tone={late ? "risk" : "warn"}>{late ? `SLA missed ${relTime(l.slaDueAt)}` : `Respond ${relTime(l.slaDueAt)}`}</Chip>}
                    </div>
                    <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
                      <Item k="Date" v={fmtDate(l.date)} />
                      <Item k="Guests" v={String(l.guestCount)} />
                      <Item k="Budget" v={`${inrShort(l.budgetMin)}–${inrShort(l.budgetMax)}`} />
                      <Item k="City" v={cityLabel(l.wedding?.weddingCity)} />
                      <Item k="Events" v={l.events.map((e) => e.name).join(", ") || "—"} />
                      <Item k="Call" v={`${l.contact?.name ?? ""} (${l.contact?.relation ?? ""})`} />
                      <Item k="Phone" v={revealed ? `${maskPhone(l.contact?.phone ?? "")} via masked line` : "Shown after you accept"} />
                      <Item k="Call back" v={[l.callbackDate && fmtDate(l.callbackDate), l.callbackWindow].filter(Boolean).join(" · ") || "Any time"} />
                    </dl>
                    {l.notes && <p className="mt-2 rounded-lg bg-ivory px-3 py-2 text-sm">“{l.notes}”</p>}
                  </div>
                  <LeadActions leadId={l.id} status={l.status} />
                </div>
                {l.quotes.length > 0 && (
                  <div className="mt-3 text-sm">
                    {l.quotes.map((q) => (
                      <div key={q.id} className="flex flex-wrap items-center gap-2 text-muted">
                        Quote{q.version ? ` v${q.version}` : ""} {inr(q.totals.total)} · {q.status} · valid till {fmtDate(q.validUntil)}
                        {q.counter && q.status === "sent" && <span className="w-full text-info-600">The couple countered: {inr(q.counter.amount)} all-in{q.counter.note ? ` ("${q.counter.note}")` : ""}. Send a revised quote below.</span>}
                        <span className="text-xs">(after {MARKETPLACE.commissionPct}% commission, {MARKETPLACE.transactionFeePct}% fee and {MARKETPLACE.gstOnFeesPct}% GST on those fees you receive about {inr(Math.round(q.totals.total * (1 - ((MARKETPLACE.commissionPct + MARKETPLACE.transactionFeePct) * (1 + MARKETPLACE.gstOnFeesPct / 100)) / 100)))})</span>
                      </div>
                    ))}
                  </div>
                )}
                {(["seen", "called", "site_visit", "shortlisted"].includes(l.status) || l.quotes.some((q) => q.counter && q.status === "sent")) && <QuoteBuilder leadId={l.id} initial={defaultQuoteLines(vendor, l.guestCount)} />}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <SectionTitle title="Bookings and payments" sub="Request payment for each milestone. The couple approves and pays. Money is held until they confirm delivery, then released to your bank account." />
          {!bookings.length && <p className="text-sm text-muted">No bookings yet.</p>}
          {bookings.map((b) => (
            <div key={b.id} className="border-t border-line py-3 first:border-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">
                  {b.wedding?.coupleNames.bride} &amp; {b.wedding?.coupleNames.groom}
                </span>
                <span className="text-sm text-muted">contract {inr(b.contractAmount)}</span>
              </div>
              <ul className="mt-2 space-y-2">
                {b.milestones.map((m, i) => {
                  const pr = b.requests.find((r) => r.milestoneLabel === m.label && !["rejected", "cancelled", "refunded"].includes(r.status));
                  return (
                    <li key={m.label} className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="flex-1">
                        {m.label} ({m.pct}%) · due {fmtDate(m.dueDate)}
                      </span>
                      {pr ? (
                        <>
                          <Chip tone={pr.status === "released" ? "good" : pr.status === "disputed" ? "risk" : "info"}>{pr.status.replace("_", " ")}</Chip>
                          <PaymentActions id={pr.id} actions={availableActions(pr.status, "vendor")} amount={pr.amount} portal="vendor" />
                        </>
                      ) : (
                        <RequestPayment bookingId={b.id} milestoneIndex={i} />
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <div className="space-y-4">
          <div className="card">
            <SectionTitle title="Payouts" />
            {payouts.length ? (
              <ul className="space-y-2 text-sm">
                {payouts.map((p) => (
                  <li key={p.id}>
                    <div className="flex justify-between">
                      <span>{p.milestoneLabel}</span>
                      <b>{inr(p.payout!.net)}</b>
                    </div>
                    <div className="text-xs text-muted">
                      TEST · Gross {inr(p.payout!.gross)} − commission {inr(p.payout!.commission)} − fee {inr(p.payout!.fee)} − GST on fees {inr(p.payout!.gst ?? 0)} · {fmtDate(p.payout!.releasedAt)}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No payouts yet.</p>
            )}
          </div>
          <div className="card">
            <SectionTitle title="Booked dates" sub="Booked dates are blocked automatically so you can't be double booked." />
            <div className="flex flex-wrap gap-1">
              {upcoming.map((x) => (
                <span key={x} className="rounded-md bg-maroon-50 px-1.5 py-0.5 text-xs">
                  {fmtDate(x, { day: "numeric", month: "short" })}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
    </>
  );
}

function Item({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wide text-muted">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}
