import { testAccount } from "@/server/testAccounts";
import { PermissionsPanel } from "@/components/admin/PermissionsPanel";
import { defaultGrants } from "@/domain/permissions";
import { rolePolicy } from "@/server/rolePolicy";
import Link from "next/link";
import { notFound } from "next/navigation";
import { categoryById, cityLabel } from "@/domain/config";
import { Applications } from "@/components/admin/Applications";
import { PaymentActions } from "@/components/budget/PaymentActions";
import { AdminLogout, AdminLogin, FeedbackTriage, VerifyPanel } from "@/components/admin/AdminTools";
import { PublicHeader } from "@/components/shell/PublicHeader";
import { cx, fmtDate, inr, relTime } from "@/lib/format";
import { adminMode, hasAdminSession } from "@/server/access";
import { adminOverview } from "@/server/community";
import { loadDB, storeInfo } from "@/server/store";

export const dynamic = "force-dynamic";

const TABS: [string, string][] = [["overview", "Overview"], ["users", "Users"], ["permissions", "Permissions"], ["feedback", "Feedback"], ["vendors", "Vendor verification"], ["disputes", "Disputes"], ["payments", "Payments log"], ["audit", "Audit log"], ["listings", "Listings"]];

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string; test?: string }> }) {
  await loadDB();
  const testSession = await testAccount();
  const mode = await adminMode();
  if (!mode) {
    if (!process.env.ADMIN_KEY) notFound();
    return <><PublicHeader context="admin" /><main className="mx-auto max-w-lg space-y-5 px-4 py-16">
      <h1 className="font-serif text-3xl">Administrator sign-in</h1>
      <AdminLogin />
    </main></>;
  }
  const { tab = "overview", test } = await searchParams;
  const a = adminOverview(mode);
  const delta = (now: number, prev: number) => (prev ? `${now >= prev ? "+" : ""}${Math.round(((now - prev) / prev) * 100)}% vs previous 30 days` : now ? "new this period" : "");
  return (
    <>
      <PublicHeader context="admin" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-rule pb-4">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h1 className="font-serif text-3xl">Admin console</h1>
            <p className="mt-1 text-sm text-muted">{mode === "demo" ? "Demo admin: sample weddings only. Real couples, feedback contacts and phone numbers are never shown here." : "Signed in as an administrator. Phone numbers stay masked."} Storage: {storeInfo().backend.startsWith("file:") ? "Local file" : storeInfo().backend}{storeInfo().persistent ? "" : " (not persistent: data resets when the server restarts)"}.</p>
          </div>
          {mode === "demo" ? !testSession && <AdminLogin /> : await hasAdminSession() && <AdminLogout />}
        </header>
        <nav className="flex flex-wrap gap-1.5" aria-label="Admin sections">
          {TABS.map(([k, l]) => <Link key={k} href={`/admin?tab=${k}`} className={cx("chip border px-3 py-1.5", tab === k ? "border-ink bg-ink text-ivory" : "border-line")}>{l}</Link>)}
        </nav>

        {tab === "permissions" && <PermissionsPanel key={mode} trial={!!testSession} demo={mode === "demo" && !testSession} initial={mode === "real" || testSession ? rolePolicy() : { revision: 0, grants: defaultGrants() }} />}
        {tab === "overview" && (
          <div className="space-y-8">
            <section className="grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-4">
              {[
                ["Accounts", a.cards.accounts.total, `${a.cards.accounts.now} new in 30 days · phone ${a.cards.accounts.phone}, Google ${a.cards.accounts.google}`],
                ["New weddings (30 days)", a.cards.newWeddings.now, delta(a.cards.newWeddings.now, a.cards.newWeddings.prev)],
                ["Active weddings (7 days)", a.cards.activeWeddings, ""],
                ["Onboarding completion", `${a.cards.onboardingCompletion}%`, ""],
                ["Activated in 7 days", a.cards.activated, "onboarded + two key actions"],
                ["Vendor leads", a.cards.leads.now, delta(a.cards.leads.now, a.cards.leads.prev)],
                ["RSVPs captured", a.cards.rsvps, ""],
                ["Call campaigns (simulated)", a.cards.aiCalls, ""],
                ["Feedback", a.cards.feedback.now, delta(a.cards.feedback.now, a.cards.feedback.prev)],
              ].map(([l, v, d]) => <div key={l as string}><div className="text-xs text-muted">{l}</div><div className="font-serif text-3xl tnum">{v}</div>{d && <div className="text-xs text-muted">{d}</div>}</div>)}
            </section>
            <section className="grid gap-8 md:grid-cols-2">
              <div>
                <h2 className="font-serif text-xl">Funnel</h2>
                <ul className="mt-3 space-y-2 text-sm">
                  {a.funnel.map(([l, n], i) => (
                    <li key={l}>
                      <div className="flex justify-between"><span>{l}</span><span className="tnum">{n}{i > 0 && a.funnel[i - 1][1] ? <span className="text-muted"> ({Math.round((n / a.funnel[i - 1][1]) * 100)}%)</span> : null}</span></div>
                      <div className="mt-1 h-1.5 rounded-full bg-rule"><div className="h-1.5 rounded-full bg-maroon-600" style={{ width: `${a.funnel[0][1] ? (n / a.funnel[0][1]) * 100 : 0}%` }} /></div>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 className="font-serif text-xl">Marketplace (test money)</h2>
                <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
                  <dt className="text-muted">Bookings value</dt><dd className="tnum">{inr(a.marketplace.gmvTest)}</dd>
                  <dt className="text-muted">Platform take</dt><dd className="tnum">{inr(a.marketplace.takeTest)}</dd>
                  <dt className="text-muted">Leads that became bookings</dt><dd>{a.marketplace.leadToBooked}%</dd>
                  <dt className="text-muted">Dispute rate</dt><dd>{a.marketplace.disputeRate}%</dd>
                  <dt className="text-muted">Average vendor response</dt><dd>{a.marketplace.avgResponseMin !== undefined ? `${a.marketplace.avgResponseMin} min` : "no data yet"}</dd>
                  <dt className="text-muted">Leads past the 24-hour callback</dt><dd>{a.marketplace.slaBreaches}</dd>
                  <dt className="text-muted">Sample vendors verified</dt><dd>{a.marketplace.verified} of {a.marketplace.vendors}</dd>
                </dl>
              </div>
            </section>
            <section>
              <h2 className="font-serif text-xl">Feature usage (30 days)</h2>
              <ul className="mt-2 grid grid-cols-2 gap-x-8 text-sm sm:grid-cols-3">{a.featureUsage.slice(0, 18).map(([k, v]) => <li key={k} className="flex justify-between border-b border-rule py-1"><span>{k.replace(/_/g, " ")}</span><span className="tnum text-muted">{v}</span></li>)}</ul>
            </section>
          </div>
        )}

        {tab === "users" && (
          <section className="overflow-x-auto">
            <p className="text-sm text-muted">Each row is a wedding workspace (sign-in accounts come with phone OTP, which isn't connected yet).</p>
            <table className="mt-3 w-full min-w-[900px] text-sm">
              <thead className="text-left text-xs text-muted"><tr>{["Couple", "Created", "Last active", "City", "Tradition", "Date", "Budget", "Guests", "Onboarding", "Events", "Vendors locked", "Family joined"].map((h) => <th key={h} className="py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-rule">
                {a.users.map((u) => (
                  <tr key={u.id} className="align-top">
                    <td className="py-2"><details><summary className="cursor-pointer">{u.couple}{u.demo ? " (sample)" : ""}</summary><ul className="mt-1 space-y-0.5 text-xs text-muted">{u.timeline.map((t, i) => <li key={i}>{relTime(t.at)}: {t.text}</li>)}</ul></details></td>
                    <td>{fmtDate(u.createdAt.slice(0, 10))}</td><td>{relTime(u.lastActive)}</td><td>{cityLabel(u.city)}</td><td>{u.tradition}</td><td>{fmtDate(u.date)}</td><td>{u.budgetBand}</td><td>{u.guests}</td><td>{u.step}</td><td>{u.events}</td><td>{u.finalized}</td><td>{u.members}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {tab === "feedback" && <FeedbackTriage items={a.feedback} canTriage={mode === "real"} />}

        {tab === "vendors" && (
          <section className="space-y-3">
            {mode === "real" && <Applications />}
            <h2 className="font-serif text-2xl">Sample verification</h2>
            <p className="text-sm text-muted">Sample vendors waiting for verification. Check each document, then approve or reject with a reason the vendor will see.</p>
            {a.pendingVerification.slice(0, 25).map((v) => <VerifyPanel key={v.id} vendor={{ id: v.id, name: v.name, category: categoryById(v.categoryId)?.singular ?? v.categoryId, city: cityLabel(v.city), phone: v.phone }} />)}
            {!a.pendingVerification.length && <p className="text-sm text-muted">Nothing waiting.</p>}
          </section>
        )}

        {tab === "disputes" && (
          <section>
            <ul className="divide-y divide-rule border-y border-rule">
              {a.disputes.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{d.vendorName} · {d.couple}</div>
                    <div className="text-xs text-muted">{d.milestoneLabel} · {inr(d.amount)} · {d.simulated ? "test money" : "real"}</div>
                    <ol className="mt-1 text-xs text-muted">{d.history.map((h, i) => <li key={i}>{relTime(h.at)}: {h.from ?? "new"} to {h.to} by {h.by.split(":").pop()}{h.note ? ` (${h.note})` : ""}</li>)}</ol>
                  </div>
                  <PaymentActions id={d.id} actions={["resolve_release", "resolve_refund"]} amount={d.amount} portal="admin" />
                </li>
              ))}
              {!a.disputes.length && <li className="py-3 text-sm text-muted">No open disputes.</li>}
            </ul>
          </section>
        )}

        {tab === "payments" && (
          <section>
            <Link href={`/admin?tab=payments${test ? "" : "&test=1"}`} className="chip border border-line px-3 py-1">{test ? "Showing test payments only" : "Show test payments only"}</Link>
            <ul className="mt-3 divide-y divide-rule border-y border-rule text-sm">
              {a.payments.filter((p) => !test || p.simulated).map((p) => (
                <li key={p.id} className="flex flex-wrap gap-3 py-2"><span className="flex-1">{p.vendorName} · {p.couple} · {p.milestoneLabel}</span><span className="chip bg-rule">{p.status.replace("_", " ")}</span>{p.simulated && <span className="chip bg-warn-100 text-warn-600">TEST</span>}<span className="w-28 text-right tnum">{inr(p.amount)}</span></li>
              ))}
            </ul>
          </section>
        )}

        {tab === "audit" && (
          <section>
            <ul className="divide-y divide-rule text-sm">{a.audit.map((x) => <li key={x.id} className="flex gap-3 py-2"><span className="w-20 shrink-0 text-xs text-muted">{relTime(x.at)}</span><span>{x.text}</span></li>)}</ul>
          </section>
        )}

        {tab === "listings" && (
          <section>
            <p className="text-sm text-muted">Public listings couples have shortlisted, and invite requests (claim requests appear here once vendors can claim listings).</p>
            <ul className="mt-3 divide-y divide-rule text-sm">{a.listings.map((l) => <li key={l.id} className="flex flex-wrap gap-3 py-2"><span className="flex-1">{l.name ?? `Google place ${l.sourceId.slice(0, 10)}…`} <span className="text-xs text-muted">{categoryById(l.categoryId)?.singular} · {l.source}</span></span><span className="chip bg-rule">{l.status.replace("_", " ")}</span>{l.invitedAt && <span className="chip bg-info-100 text-info-600">invite requested</span>}</li>)}{!a.listings.length && <li className="py-2 text-muted">None yet.</li>}</ul>
          </section>
        )}
      </main>
    </>
  );
}
