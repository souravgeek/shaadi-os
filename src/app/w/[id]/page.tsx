import Link from "next/link";
import { weddingState } from "@/server/services";
import { categoryById } from "@/domain/config";
import { BudgetBar, Chip, ProgressRing, SectionTitle } from "@/components/ui";
import { NudgeList } from "@/components/NudgeList";
import { SimulateButton } from "@/components/SimulateButton";
import { fmtDate, inr, inrShort } from "@/lib/format";
import { session } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Dashboard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = weddingState(id);
  const { t } = await session();
  const risks = s.suggestions.filter((x) => x.severity === "critical" || x.severity === "warning");
  const doneTasks = s.tasks.filter((x) => x.status === "done").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-serif text-2xl font-semibold">
          {s.wedding.coupleNames.bride} &amp; {s.wedding.coupleNames.groom}
        </h1>
        <SimulateButton weddingId={id} />
      </div>
      {/* Headline: countdown, progress, budget */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="card flex items-center gap-5">
          <ProgressRing pct={s.progress.pct} label={t("dash.progress")} />
          <div>
            <div className="font-serif text-4xl font-semibold">{s.daysToGo ?? "—"}</div>
            <div className="text-sm text-muted">{s.daysToGo !== undefined ? t("dash.daysToGo") : "Set your date"}</div>
            <div className="mt-1 text-xs text-muted">
              {s.progress.finalized.length} of {s.progress.applicable.length} vendor categories locked
            </div>
          </div>
        </div>
        <div className="card lg:col-span-2">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-lg font-semibold">Budget</h2>
            <Link href={`/w/${id}/budget`} className="text-sm text-maroon-600 hover:underline">
              Details →
            </Link>
          </div>
          <div className="mt-3">
            <BudgetBar planned={s.wedding.totalBudget} committed={s.budget.totals.committed} paid={s.budget.totals.paid} />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <Metric label="Total budget" value={inrShort(s.wedding.totalBudget)} />
            <Metric label="Committed" value={inrShort(s.budget.totals.committed)} dot="bg-marigold-400" sub={`${s.budget.utilisationPct}%`} />
            <Metric label="Paid" value={inrShort(s.budget.totals.paid)} dot="bg-maroon-600" />
            <Metric label="Still to pay vendors" value={inrShort(s.budget.totals.balance)} />
          </dl>
        </div>
      </section>

      {/* Done / Next / At risk */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="card">
          <SectionTitle title={t("dash.done")} />
          <ul className="space-y-1.5 text-sm">
            {s.progress.finalized.map((c) => {
              const b = s.bookings.find((x) => x.categoryId === c);
              const d = s.decisions.find((x) => x.categoryId === c && x.decision === "yes");
              return (
                <li key={c} className="flex items-center gap-2">
                  <span className="text-henna-600">✓</span>
                  <span>{categoryById(c)?.label}</span>
                  <span className="truncate text-xs text-muted">{b?.vendor?.name ?? d?.vendorName}</span>
                </li>
              );
            })}
            {!s.progress.finalized.length && <li className="text-muted">Nothing booked yet. Start with the venue.</li>}
          </ul>
          <p className="mt-3 text-xs text-muted">
            {doneTasks} of {s.tasks.length} checklist tasks done
          </p>
        </div>
        <div className="card">
          <SectionTitle title={t("dash.next")} />
          <ol className="space-y-2 text-sm">
            {s.nextActions.map((a, i) => (
              <li key={i}>
                <Link href={a.href ?? "#"} className="flex gap-2 hover:text-maroon-600">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-maroon-50 text-[11px] font-semibold text-maroon-700">{i + 1}</span>
                  <span>
                    {a.title}
                    {a.due && <span className="block text-xs text-muted">due {fmtDate(a.due)}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
        <div className="card">
          <SectionTitle title={t("dash.risk")} />
          {risks.length ? (
            <NudgeList weddingId={id} items={risks.slice(0, 4)} compact />
          ) : (
            <p className="text-sm text-muted">No risks right now 🎉</p>
          )}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <SectionTitle title="Suggestions" sub="Rules check your plan continuously. Act on a suggestion, snooze it for 3 days, or dismiss it." />
          <NudgeList weddingId={id} items={s.suggestions.filter((x) => !risks.slice(0, 4).includes(x)).slice(0, 8)} />
        </div>
        <div className="space-y-4">
          <div className="card">
            <SectionTitle title="Payments due" action={<Link href={`/w/${id}/budget`} className="text-sm text-maroon-600">All →</Link>} />
            {s.upcomingPayments.length ? (
              <ul className="space-y-2 text-sm">
                {s.upcomingPayments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{p.vendor?.name}</span>
                      <span className="text-xs text-muted">
                        {p.milestoneLabel} · due {fmtDate(p.dueDate)}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-medium">{inr(p.amount)}</span>
                      <Chip tone={p.status === "approved" ? "info" : "warn"}>{p.status === "approved" ? "Approved, not paid" : "Needs approval"}</Chip>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Nothing due.</p>
            )}
          </div>
          <div className="card">
            <SectionTitle title="RSVPs" action={<Link href={`/w/${id}/guests`} className="text-sm text-maroon-600">Guests →</Link>} />
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-maroon-50 p-2">
                <div className="font-serif text-2xl font-semibold">{s.rsvp.guests}</div>
                <div className="text-[11px] text-muted">guests on the list ({s.rsvp.invitedHeads} people)</div>
              </div>
              <div className="rounded-xl bg-henna-100 p-2">
                <div className="font-serif text-2xl font-semibold">{s.rsvp.confirmedHeads}</div>
                <div className="text-[11px] text-muted">confirmed at the biggest event</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section>
        <SectionTitle title="Events" sub="Progress shows how many of each event's vendors are finalized." action={<Link href={`/w/${id}/events`} className="text-sm text-maroon-600">Edit events →</Link>} />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {s.eventCards.map(({ event, progress, headcount }) => (
            <div key={event.id} className="card">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-medium">{event.name}</div>
                  <div className="text-xs text-muted">
                    {fmtDate(event.date, { weekday: "short", day: "numeric", month: "short" })} · {event.city ?? "city TBD"}
                  </div>
                </div>
                <span className="font-serif text-lg font-semibold">{progress}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-maroon-50">
                <div className="h-full bg-maroon-600" style={{ width: `${progress}%` }} />
              </div>
              <div className="mt-2 flex justify-between text-xs text-muted">
                <span>{event.guestsBride + event.guestsGroom} planned</span>
                <span>
                  {headcount.confirmedHeads} confirmed · {headcount.pending} pending
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value, sub, dot }: { label: string; value: string; sub?: string; dot?: string }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-xs text-muted">
        {dot && <span className={`h-2 w-2 rounded-full ${dot}`} />}
        {label}
      </dt>
      <dd className="font-serif text-lg font-semibold">
        {value} {sub && <span className="text-xs font-normal text-muted">{sub}</span>}
      </dd>
    </div>
  );
}
