import Link from "next/link";
import { categoryById, cityLabel, TRADITIONS } from "@/domain/config";
import { describeAudit } from "@/domain/auditText";
import { ROLE_LABEL } from "@/domain/permissions";
import { BudgetBar, PersonChip, ProgressRing, Status } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { NudgeList } from "@/components/NudgeList";
import { eventColor } from "@/lib/eventColor";
import { fmtDate, fmtDay, inr, inrShort, plural } from "@/lib/format";
import { session } from "@/lib/session";
import { quotaUsage, weddingState } from "@/server/services";
import { pageCtx } from "@/server/page";
import { readDB } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function Overview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ welcome?: string }> }) {
  const { id } = await params;
  const { welcome } = await searchParams;
  const { viewer, allow } = await pageCtx(id);
  const s = weddingState(id);
  // Suggestions combine money, vendor and task data. Show the personal dashboard
  // whenever a collaborator has a narrower view of those records.
  const personal = !allow("budget.view") || !allow("vendors.view") || !allow("tasks.all");
  const { t } = await session();
  const w = s.wedding;
  const tradition = w.communityIds.map((c) => TRADITIONS.flatMap((x) => x.communities).find((x) => x.id === c)?.label).filter(Boolean).join(" + ") || w.traditionIds.map((x) => TRADITIONS.find((y) => y.id === x)?.label).join(" + ");
  const nextEvent = s.events.find((e) => e.enabled && e.date && s.daysToGo !== undefined && e.date >= new Date().toISOString().slice(0, 10));
  const pendingCats = s.progress.pending.map((c) => categoryById(c)?.singular.toLowerCase()).filter(Boolean);
  const contactById = new Map(s.contacts.map((c) => [c.id, c]));
  const myTasks = s.tasks.filter((x) => x.ownerContactId === viewer.contactId && x.status !== "done").sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));

  // ---------------- hero (compact, ~220px)
  const hero = (
    <section className="flex flex-wrap items-end justify-between gap-6 border-b border-rule pb-6">
      <div>
        <h1 className="font-serif text-4xl leading-tight tracking-tight sm:text-5xl">
          {w.coupleNames.bride} <span className="text-muted">&amp;</span> {w.coupleNames.groom}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {tradition} · {cityLabel(w.weddingCity)} · {w.mainDate ? fmtDate(w.mainDate, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : t("datePending")}
          {allow("settings") && (
            <>
              {" · "}
              <Link className="text-maroon-700 hover:underline" href={`/onboarding/${id}?step=1`}>Edit setup</Link>
            </>
          )}
        </p>
      </div>
      {s.daysToGo !== undefined && (
        <div className="text-right">
          <div className="font-serif text-6xl leading-none tnum">{Math.abs(s.daysToGo)}</div>
          <div className="mt-1 text-sm text-muted">{s.daysToGo >= 0 ? `${t("home.daysToGo")} · about ${Math.round(s.daysToGo / 7)} weeks` : "days since the wedding"}</div>
        </div>
      )}
    </section>
  );

  // ---------------- family collaborator: "My part"
  if (viewer.role === "family" || personal) {
    const db = readDB();
    const me = s.contacts.find((c) => c.id === viewer.contactId);
    const used = me ? quotaUsage(db, id, me.id) : 0;
    const myGuests = db.guests.filter((g) => g.weddingId === id && g.addedByContactId === viewer.contactId);
    return (
      <div className="space-y-8">
        {hero}
        {welcome && <p className="rounded-[6px] bg-henna-100 px-3 py-2 text-sm text-henna-600">Welcome, {viewer.name.split(" ")[0]}. This is your part of the plan.</p>}
        <div className="grid gap-8 lg:grid-cols-3">
          <section>
            <h2 className="font-serif text-xl">{t("home.myTasks")}</h2>
            <ul className="mt-3 divide-y divide-rule">
              {myTasks.slice(0, 6).map((x) => <li key={x.id} className="py-2 text-sm">{x.title}<div className="text-xs text-muted">{x.dueDate ? `Due ${fmtDay(x.dueDate)}` : "No date"}</div></li>)}
              {!myTasks.length && <li className="py-2 text-sm text-muted">Nothing assigned to you right now.</li>}
            </ul>
            <Link href={`/w/${id}/checklist`} className="mt-2 inline-block text-sm text-maroon-700">All my tasks</Link>
          </section>
          <section>
            <h2 className="font-serif text-xl">{t("home.myGuests")}</h2>
            <p className="mt-2 text-sm">{me?.quota ? <>You've added <strong className="tnum">{used}</strong> of your <strong>{me.quota}</strong> seats.</> : "Add the guests from your side of the family."}</p>
            {me?.quota ? <div className="mt-2"><BudgetBar planned={me.quota} committed={used} paid={0} compact /></div> : null}
            <p className="mt-2 text-sm text-muted">{plural(myGuests.filter((g) => g.approval === "pending").length, "name is", "names are")} waiting for the couple's approval.</p>
            <Link href={`/w/${id}/guests`} className="btn-secondary mt-3">{allow("guests.edit_own") ? "Add my guests" : "My guests"}</Link>
          </section>
          <section>
            <h2 className="font-serif text-xl">Events I'm part of</h2>
            <ul className="mt-3 space-y-2">
              {s.events.filter((e) => e.enabled).map((e) => (
                <li key={e.id} className="flex items-center gap-2 text-sm"><span className="h-2.5 w-2.5 rounded-full" style={{ background: eventColor(e.templateKey) }} />{e.name}<span className="text-muted">· {fmtDay(e.date)} {e.startTime ?? ""}</span></li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    );
  }

  // ---------------- primary contact: operations home
  const approvals = s.upcomingPayments.filter((p) => p.status === "requested");
  const callbacks = s.leads.filter((l) => l.callContactId === viewer.contactId && ["sent", "seen"].includes(l.status));

  return (
    <div className="space-y-8">
      {hero}
      {s.wedding.compressed && s.daysToGo !== undefined && s.daysToGo < 120 && s.daysToGo > 0 && (
        <p className="text-sm text-muted"><Icon name="timer" size={14} className="mr-1 inline" />Compressed timeline: with {s.daysToGo} days to go, tasks are spaced into the time you have.</p>
      )}
      {s.risk && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-risk-600/25 bg-risk-100 px-4 py-2.5 text-sm text-risk-600" role="alert">
          <span><Icon name="alert" size={14} className="mr-1.5 inline" />{s.risk.text}</span>
          {s.risk.href && <Link href={s.risk.href} className="font-semibold underline">{s.risk.action}</Link>}
        </div>
      )}

      {viewer.role === "primary_contact" && allow("payments.approve") && (
        <section className="grid gap-6 sm:grid-cols-2">
          <div>
            <h2 className="font-serif text-xl">{t("home.approvals")}</h2>
            {approvals.length ? approvals.map((p) => <p key={p.id} className="mt-2 text-sm">{p.vendor?.name}: {p.milestoneLabel} <span className="tnum">{inr(p.amount)}</span></p>) : <p className="mt-2 text-sm text-muted">Nothing waiting for you.</p>}
            <Link href={`/w/${id}/budget`} className="mt-2 inline-block text-sm text-maroon-700">Review payments</Link>
          </div>
          <div>
            <h2 className="font-serif text-xl">{t("home.callbacks")}</h2>
            {callbacks.length ? callbacks.map((l) => <p key={l.id} className="mt-2 text-sm">{l.vendor?.name} will call you{l.callbackWindow ? ` (${l.callbackWindow})` : ""}</p>) : <p className="mt-2 text-sm text-muted">No vendor calls expected.</p>}
          </div>
        </section>
      )}

      <div className="grid gap-10 lg:grid-cols-3">
        <section className="lg:col-span-2">
          <h2 className="font-serif text-2xl">{t("home.nextMoves")}</h2>
          <p className="mt-1 text-sm text-muted">
            {s.progress.finalized.length ? `${s.progress.finalized.map((c) => categoryById(c)?.singular).join(", ")} ${s.progress.finalized.length === 1 ? "is" : "are"} locked. ` : "Nothing is locked yet. "}
            {pendingCats.length ? `Still open: ${pendingCats.join(", ")}.` : "Every essential vendor is booked."}
          </p>
          <ol className="mt-4 divide-y divide-rule border-y border-rule">
            {s.nextMoves.map((m, i) => (
              <li key={m.key} className="flex flex-wrap items-center gap-4 py-4">
                <span className="font-serif text-2xl text-muted tnum">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{m.title}</div>
                  <div className="mt-0.5 text-sm text-muted">{m.why}</div>
                  {m.kind === "task" && (
                    <div className="mt-1.5">
                      <PersonChip name={m.owner?.name} relation={m.owner?.relation} />
                    </div>
                  )}
                </div>
                {m.href && <Link href={m.href} className="btn-primary min-h-9">Do it</Link>}
              </li>
            ))}
            {!s.nextMoves.length && <li className="py-4 text-sm text-muted">You're all caught up. Enjoy the quiet.</li>}
          </ol>
          {s.suggestions.length > s.nextMoves.length && (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm text-maroon-700">All suggestions ({s.suggestions.length})</summary>
              <div className="mt-3"><NudgeList weddingId={id} items={s.suggestions} /></div>
            </details>
          )}
        </section>

        <section>
          <h2 className="font-serif text-2xl">{t("home.whereYouStand")}</h2>
          <div className="mt-4 flex items-center gap-4">
            <ProgressRing pct={s.progress.pct} size={96} />
            <p className="text-sm text-muted">{s.progress.finalized.length} of {s.progress.applicable.length} essential vendors locked{s.progress.optional.length ? `, plus ${s.progress.optionalFinalized.length} of ${s.progress.optional.length} optional` : ""}.</p>
          </div>
          <dl className="mt-4 divide-y divide-rule text-sm">
            <Line href={`/w/${id}/events`} label="Events" status={<Status tone="ok">{plural(s.events.filter((e) => e.enabled).length, "event")}</Status>} text={nextEvent ? `Next: ${nextEvent.name}, ${fmtDay(nextEvent.date)}${nextEvent.city ? `, ${cityLabel(nextEvent.city)}` : ""}` : "Dates pending"} />
            <Line href={`/w/${id}/guests`} label="Guests" status={<Status tone={s.rsvp.confirmedHeads < s.rsvp.mainInvited * 0.5 ? "attention" : "ok"}>{s.rsvp.confirmedHeads} confirmed</Status>} text={`of ${s.rsvp.mainInvited} invited to the wedding, ${Math.max(s.rsvp.mainInvited - s.rsvp.confirmedHeads, 0)} to chase`} />
            <Line href={`/w/${id}/vendors`} label="Vendors" status={<Status tone={s.progress.pending.length ? "attention" : "done"}>{s.progress.finalized.length} of {s.progress.applicable.length}</Status>} text={pendingCats.length ? `${pendingCats.join(", ")} still open` : "All essentials locked"} />
            {allow("budget.view") && <Line href={`/w/${id}/budget`} label="Money" status={<Status tone={s.budget.overCeiling ? "risk" : "ok"}>{inrShort(s.budget.totals.committed)}</Status>} text={`committed of ${inrShort(w.totalBudget)}; ${inrShort(Math.max(w.totalBudget - s.budget.totals.committed, 0))} unallocated`} />}
            {allow("stay.view") && <Line href={`/w/${id}/stay`} label="Rooms" status={<Status tone={s.stay.shortNight ? "attention" : "ok"}>{s.stay.roomsPeak} needed</Status>} text={s.stay.shortNight ? `short by ${s.stay.shortNight.short} on ${fmtDay(s.stay.shortNight.night)}` : `${s.stay.households} households need a room`} />}
          </dl>
        </section>
      </div>

      <section>
        <h2 className="font-serif text-2xl">{t("home.timeline")}</h2>
        <ol className="relative mt-4 ml-2 border-l border-line pl-6">
          {s.eventCards.map(({ event: e, progress, headcount }) => (
            <li key={e.id} className="relative pb-5">
              <span className="absolute -left-[31px] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-ivory" style={{ background: eventColor(e.templateKey) }} />
              <div className="flex flex-wrap items-baseline gap-x-3">
                <Link href={`/w/${id}/events`} className="font-serif text-lg hover:underline">{e.name}</Link>
                <span className="text-sm text-muted">{fmtDay(e.date)}{e.startTime ? `, ${e.startTime}` : ""} · {cityLabel(e.city)}</span>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 text-xs text-muted">
                <span className="tnum">{headcount.confirmedHeads} confirmed / {headcount.invitedHeads} invited / {headcount.planned} planned</span>
                <span>{progress === null ? t("nothingToBook") : `${progress}% of vendors locked`}</span>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-8 border-t border-rule pt-6 md:grid-cols-3">
        {allow("budget.view") && (
          <div>
            <h3 className="font-serif text-lg">{t("home.money")}</h3>
            <div className="mt-3"><BudgetBar planned={w.totalBudget} committed={s.budget.totals.committed} paid={s.budget.totals.paid} /></div>
            <p className="mt-2 text-xs text-muted tnum">Committed {inr(s.budget.totals.committed)} · Paid (real) {inr(s.budget.totals.paid)}{s.budget.totals.testPaid ? ` · Test ${inr(s.budget.totals.testPaid)}` : ""}</p>
            <p className="mt-1 text-xs text-muted">Bride's side paid {inr(s.settlement.paidBride)}, groom's side {inr(s.settlement.paidGroom)}.</p>
          </div>
        )}
        <div>
          <h3 className="font-serif text-lg">{t("home.guests")}</h3>
          <ul className="mt-3 space-y-2 text-xs">
            {s.headcounts.map((h) => {
              const ev = s.events.find((e) => e.id === h.eventId)!;
              return (
                <li key={h.eventId}>
                  <div className="flex justify-between"><span>{ev.name}</span><span className="tnum text-muted">{h.confirmedHeads}/{h.invitedHeads}</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-rule"><div className="h-1.5 rounded-full" style={{ width: `${h.invitedHeads ? Math.min(100, (h.confirmedHeads / h.invitedHeads) * 100) : 0}%`, background: eventColor(ev.templateKey) }} /></div>
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <h3 className="font-serif text-lg">{t("home.activity")}</h3>
          <ul className="mt-3 space-y-2 text-xs text-muted">
            {s.recent.slice(0, 6).map((a) => <li key={a.id}>{describeAudit(a)}</li>)}
          </ul>
          <p className="mt-3 text-xs text-muted">You are viewing as {viewer.name} ({ROLE_LABEL[viewer.role]}). {contactById.size} people in this plan.</p>
        </div>
      </section>
    </div>
  );
}

function Line({ label, status, text, href }: { label: string; status: React.ReactNode; text: string; href: string }) {
  return (
    <Link href={href} className="flex items-baseline gap-3 py-2.5 hover:bg-rule/50">
      <dt className="w-16 shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 flex-1">
        {status} <span className="text-muted">{text}</span>
      </dd>
    </Link>
  );
}
