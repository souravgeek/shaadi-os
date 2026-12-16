"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ScheduledBlock } from "@/domain/dayof";
import { api } from "@/lib/api";
import { cx } from "@/lib/format";
import { Icon } from "../Icon";

type Ev = { id: string; name: string; when: string; color: string; schedule: ScheduledBlock[]; vendors: { categoryId: string; name: string }[]; checkins: { categoryId: string; status: string }[] };

export function DayOf({ weddingId, events, notices, emergency, duties, canRun }: { weddingId: string; events: Ev[]; notices: { id: string; to: string; text: string; at: string }[]; emergency: { label: string; phone: string }[]; duties: { name: string; relation: string; tasks: string[] }[]; canRun: boolean }) {
  const router = useRouter();
  const [active, setActive] = useState(events.find((e) => e.schedule.length)?.id ?? events[0]?.id);
  const [msg, setMsg] = useState("");
  const [list, setList] = useState(emergency);
  const [block, setBlock] = useState({ title: "", start: "", durationMin: "30" });
  const ev = events.find((e) => e.id === active);
  const post = async (body: Record<string, unknown>, ok?: string) => {
    try {
      const r = await api<{ notices?: { to: string }[] }>(`/api/weddings/${weddingId}/dayof`, "POST", body);
      setMsg(ok ?? (r.notices ? `Times updated. ${r.notices.length} vendor notice${r.notices.length === 1 ? "" : "s"} queued.` : "Saved"));
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2" role="tablist">
          {events.map((e) => (
            <button key={e.id} role="tab" aria-selected={e.id === active} onClick={() => setActive(e.id)} className={cx("flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm", e.id === active ? "border-ink bg-ink text-ivory" : "border-line bg-paper")}>
              <span className="h-2 w-2 rounded-full" style={{ background: e.color }} />{e.name}
            </button>
          ))}
        </div>
        {ev && (
          <section>
            <h2 className="font-serif text-2xl">{ev.name} <span className="text-base text-muted">· {ev.when}</span></h2>
            {ev.schedule.length ? (
              <ol className="relative mt-4 ml-2 border-l-2 pl-6" style={{ borderColor: ev.color }}>
                {ev.schedule.map((s) => (
                  <li key={s.block.id} className={cx("relative pb-5", s.block.done && "opacity-60")}>
                    <span className="absolute -left-[33px] top-1 h-4 w-4 rounded-full border-2 border-ivory" style={{ background: s.block.done ? "var(--color-line)" : ev.color }} />
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">
                          <span className="tnum">{s.actual}</span>
                          {s.shiftMin !== 0 && <span className="ml-1 text-xs text-warn-600 line-through">{s.planned}</span>}
                          <span className="ml-2">{s.block.title}</span>
                        </div>
                        <div className="text-xs text-muted">until {s.end}{s.block.categoryId ? ` · ${ev.vendors.find((v) => v.categoryId === s.block.categoryId)?.name ?? s.block.categoryId}` : ""}{s.block.delayMin ? ` · running ${s.block.delayMin} min late` : ""}</div>
                      </div>
                      {canRun && (
                        <div className="flex gap-1">
                          {[15, 40].map((m) => <button key={m} className="btn-ghost min-h-9 px-2 text-xs" onClick={() => post({ action: "delay", eventId: ev.id, blockId: s.block.id, minutes: m })}>+{m} min</button>)}
                          <button className="btn-ghost min-h-9 px-2 text-xs" onClick={() => post({ action: "done", eventId: ev.id, blockId: s.block.id, done: !s.block.done }, s.block.done ? "Reopened" : "Marked done")}>{s.block.done ? "Undo" : "Done"}</button>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-muted">No run-of-show yet for this event. Add the blocks below: arrival, rituals, food, photos.</p>
            )}
            {canRun && (
              <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); post({ action: "block", eventId: ev.id, block: { ...block, durationMin: Number(block.durationMin) } }, "Block added").then(() => setBlock({ title: "", start: "", durationMin: "30" })); }}>
                <label><span className="label">Block</span><input required className="input" value={block.title} onChange={(e) => setBlock({ ...block, title: e.target.value })} placeholder="e.g. Varmala" /></label>
                <label><span className="label">Starts</span><input required type="time" className="input" value={block.start} onChange={(e) => setBlock({ ...block, start: e.target.value })} /></label>
                <label><span className="label">Minutes</span><input type="number" min={5} className="input w-24" value={block.durationMin} onChange={(e) => setBlock({ ...block, durationMin: e.target.value })} /></label>
                <button className="btn-secondary">Add</button>
              </form>
            )}
            {ev.vendors.length > 0 && (
              <div className="mt-6">
                <h3 className="font-serif text-lg">Vendor check-in</h3>
                <ul className="mt-2 divide-y divide-rule text-sm">
                  {ev.vendors.map((v) => {
                    const st = ev.checkins.find((c) => c.categoryId === v.categoryId)?.status;
                    return (
                      <li key={v.categoryId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <span>{v.name}</span>
                        <span className="flex gap-1">
                          {(["arrived", "setup", "ready"] as const).map((x) => (
                            <button key={x} disabled={!canRun} onClick={() => post({ action: "checkin", eventId: ev.id, categoryId: v.categoryId, status: x }, `${v.name}: ${x}`)} className={cx("chip border px-2.5 py-1", st === x ? "border-ink bg-ink text-ivory" : "border-line")}>{x === "setup" ? "Setting up" : x === "arrived" ? "Arrived" : "Ready"}</button>
                          ))}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
        )}
        {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
      </div>
      <aside className="space-y-6">
        <section>
          <h2 className="font-serif text-lg">Notices queued</h2>
          <p className="text-xs text-muted">Messages for vendors when times move. Sending by WhatsApp needs a messaging provider (not connected in the beta), so share them yourself for now.</p>
          <ul className="mt-2 space-y-2 text-sm">{notices.slice(0, 8).map((n) => <li key={n.id}><span className="font-medium">{n.to}:</span> {n.text}</li>)}{!notices.length && <li className="text-muted">Nothing queued.</li>}</ul>
        </section>
        <section>
          <h2 className="font-serif text-lg">Emergency sheet</h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {list.map((e, i) => (
              <li key={i} className="flex items-center gap-2">
                {canRun ? (
                  <>
                    <input aria-label="Label" className="input py-1" value={e.label} onChange={(x) => setList(list.map((y, j) => (j === i ? { ...y, label: x.target.value } : y)))} />
                    <input aria-label="Phone" className="input w-28 py-1" value={e.phone} onChange={(x) => setList(list.map((y, j) => (j === i ? { ...y, phone: x.target.value } : y)))} />
                  </>
                ) : (
                  <span className="flex-1">{e.label}</span>
                )}
                {e.phone && <a className="btn-ghost min-h-8 px-2" href={`tel:${e.phone.replace(/\s/g, "")}`} aria-label={`Call ${e.label}`}><Icon name="phone" size={14} /></a>}
              </li>
            ))}
          </ul>
          {canRun && (
            <div className="mt-2 flex gap-2">
              <button className="btn-ghost min-h-9 text-xs" onClick={() => setList([...list, { label: "", phone: "" }])}><Icon name="plus" size={12} />Add a contact</button>
              <button className="btn-secondary min-h-9 text-xs" onClick={() => post({ action: "emergency", list }, "Emergency sheet saved")}>Save</button>
            </div>
          )}
          <p className="mt-1 text-xs text-muted">Add the nearest hospital, venue manager, electrician and generator contact. We don't fill these in for you; numbers must be checked.</p>
        </section>
        <section>
          <h2 className="font-serif text-lg">Family duty cards</h2>
          <ul className="mt-2 space-y-3 text-sm">{duties.map((d) => <li key={d.name}><div className="font-medium">{d.name} <span className="text-xs text-muted">{d.relation}</span></div><ul className="mt-0.5 list-disc pl-5 text-xs text-muted">{d.tasks.map((t) => <li key={t}>{t}</li>)}</ul></li>)}</ul>
        </section>
      </aside>
    </div>
  );
}
