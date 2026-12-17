import { useState } from "react";
import { isCall, isPlanner, templates, type Brief, type Report } from "@/domain/communications";
import { cx, fmtDay } from "@/lib/format";
import { Icon } from "../Icon";

const outcomes = {
  delivered: "Delivered", confirmed: "Confirmed", declined: "Declined", maybe: "Maybe",
  callback: "Call back", wrong_number: "Wrong number", no_answer: "No answer", escalated: "Family follow-up",
};

function timestamp(at: string) {
  return new Date(at).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false,
  });
}

export function DeliveryReports({ data, reports, start }: { data: Brief; reports: Report[]; start: () => void }) {
  const [selected, setSelected] = useState(reports[0]?.id);
  const report = reports.find(r => r.id === selected) ?? reports[0];
  if (!report) return <section className="card py-12 text-center">
    <Icon name="clipboard" size={36} className="mx-auto text-maroon-600" />
    <h2 className="mt-4 font-serif text-2xl">No tests yet</h2>
    <p className="mt-2 text-sm text-muted">Run a simulation to see recipient outcomes and who needs a follow-up.</p>
    <button className="btn-primary mt-5" onClick={start}>Create an update</button>
  </section>;
  return <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[290px_1fr]">
    <section>
      <h2 className="font-serif text-xl">Recent tests</h2>
      <p className="mt-1 text-xs text-muted">Latest 25 simulations · India time</p>
      <div className="mt-3 max-h-52 space-y-2 overflow-auto p-1 lg:max-h-[60vh]">
        {reports.map(r => <button key={r.id} aria-pressed={r.id === report.id} onClick={() => setSelected(r.id)} className={cx("flex w-full items-center gap-3 rounded-lg border p-3 text-left text-sm", r.id === report.id ? "border-maroon-500 bg-maroon-50 text-maroon-700" : "border-line bg-paper hover:border-maroon-500")}>
          <Icon name={isCall(r.template) ? "phone" : "message"} />
          <span className="flex-1 font-semibold">{templates[r.template]}<span className="block text-xs font-normal text-muted">{timestamp(r.createdAt)}</span></span>
          <span className="tnum">{r.results.length}</span>
        </button>)}
      </div>
    </section>
    <ReportDetail key={report.id} report={report} data={data} />
  </div>;
}

function ReportDetail({ report, data }: { report: Report; data: Brief }) {
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const names = new Map((isPlanner(report.template) ? data.planners : data.guests).map(p => [p.id, p.name]));
  const counts = new Map<keyof typeof outcomes, number>();
  for (const r of report.results) counts.set(r.outcome, (counts.get(r.outcome) ?? 0) + 1);
  const rows = report.results.filter(r => (!filter || r.outcome === filter) &&
    (names.get(r.id) ?? "Removed recipient").toLowerCase().includes(query.toLowerCase()));
  return <section className="card motion-enter min-w-0">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-serif text-2xl">{templates[report.template]}</h2>
      <span className="chip bg-warn-100 text-warn-600">Simulated</span>
    </div>
    <p className="mt-1 text-sm text-muted">{isCall(report.template) ? "AI Calls" : "WhatsApp"} · {timestamp(report.createdAt)} IST{report.plannedDate && ` · Schedule for ${fmtDay(report.plannedDate)}`}</p>
    <div className="mt-5 flex flex-wrap gap-2">
      <button onClick={() => setFilter("")} aria-pressed={!filter} className={cx("chip border px-3 py-2", !filter ? "bg-ink text-paper" : "border-line")}>All {report.results.length}</button>
      {[...counts].map(([key, n]) => <button key={key} aria-pressed={key === filter} onClick={() => setFilter(key === filter ? "" : key)}
        className={cx("chip border px-3 py-2", key === filter ? "bg-ink text-paper" : "border-line hover:bg-rule")}>{outcomes[key]} {n}</button>)}
    </div>
    {Object.keys(report.skipped).length > 0 && <p className="mt-3 text-xs text-muted">Skipped · {Object.entries(report.skipped).map(([key,n]) => `${key} (${n})`).join(" · ")}</p>}
    {isCall(report.template) && Object.keys(report.attendance).length > 0 && (
      <details className="mt-4 rounded-lg bg-ivory p-3 text-sm">
        <summary>Simulated attendance by event</summary>
        {Object.entries(report.attendance).map(([id, n]) => (
          <p key={id} className="mt-2 flex justify-between"><span>{data.events.find(e => e.id === id)?.name ?? "Past event"}</span><strong>{n}</strong></p>
        ))}
      </details>
    )}
    <input className="input mt-4" type="search" aria-label="Search recipients" placeholder="Search recipients" value={query} onChange={e => setQuery(e.target.value)} />
    <ul className="mt-3 max-h-[48vh] divide-y divide-rule overflow-auto">
      {rows.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3 pr-2 text-sm">
        <span>{names.get(row.id) ?? "Removed recipient"}{row.outcome === "delivered" && <span className="text-xs text-muted"> · {row.length} characters</span>}{!!row.attending && <span className="text-xs text-muted"> · {row.attending} attending</span>}</span>
        <span className={cx("chip", ["delivered","confirmed"].includes(row.outcome) ? "bg-henna-100 text-henna-600" : "bg-warn-100 text-warn-600")}>{outcomes[row.outcome]}</span>
      </li>)}
      {!rows.length && <li className="py-5 text-sm text-muted">No matching recipients.</li>}
    </ul>
  </section>;
}
