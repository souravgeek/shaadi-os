"use client";

import { usePermission } from "../shell/PermissionProvider";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { EventHeadcount } from "@/domain/guests";
import type { Guest, InviteOverride } from "@/domain/types";
import { api } from "@/lib/api";
import { cx, fmtDate } from "@/lib/format";
import { Chip, SectionTitle } from "@/components/ui";

const PAGE_SIZE = 20;

type Ev = { id: string; name: string; date?: string; time?: string; planned: number };

const OUTCOME: Record<string, { label: string; tone: "good" | "risk" | "warn" | "neutral" | "info" }> = {
  confirmed: { label: "Confirmed", tone: "good" },
  declined: { label: "Declined", tone: "neutral" },
  maybe: { label: "Maybe", tone: "warn" },
  no_answer: { label: "No answer", tone: "neutral" },
  callback: { label: "Call back", tone: "info" },
  wrong_number: { label: "Wrong number", tone: "risk" },
  escalated: { label: "Needs a family call", tone: "risk" },
};

export function GuestsWorkspace({ editableIds, weddingId, couple, guests, invites, events, headcounts, demoCalls }: { editableIds: string[]; demoCalls: boolean; weddingId: string; couple: string; guests: Guest[]; invites: InviteOverride[]; events: Ev[]; headcounts: EventHeadcount[] }) {
  const router = useRouter();
  const canAdd = usePermission("guests.edit_own");
  const canToggleFamilies = usePermission("guests.edit_all");
  const editable = new Set(editableIds);
  const [tab, setTab] = useState<"list" | "matrix" | "calls">("matrix");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [filter, setFilter] = useState({ side: "", q: "" });
  const idx = useMemo(() => new Map(invites.map((i) => [`${i.guestId}:${i.eventId}`, i])), [invites]);
  const groups = [...new Set(guests.map((g) => g.group).filter(Boolean))] as string[];
  const shown = guests.filter((g) => (!filter.side || g.side === filter.side) && (!filter.q || g.name.toLowerCase().includes(filter.q.toLowerCase())));

  const toggle = async (body: { guestId?: string; group?: string; eventId: string; invited: boolean }) => {
    await api(`/api/weddings/${weddingId}/invites`, "PUT", body);
    router.refresh();
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-serif text-2xl font-semibold">Guests and RSVPs</h1>
          <p className="text-sm text-muted">
            {guests.length} guests · {guests.reduce((s, g) => s + 1 + g.plusOnes, 0)} people including plus-ones. Everyone is invited to every event unless you switch them off.
          </p>
        </div>
      </header>

      {/* Live RSVP dashboard */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {events.map((e) => {
          const h = headcounts.find((x) => x.eventId === e.id);
          if (!h) return null;
          const over = h.confirmedHeads > e.planned;
          return (
            <div key={e.id} className="card p-3 sm:p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-sm font-medium">{e.name}</span>
                <span className="text-xs text-muted">{fmtDate(e.date, { day: "numeric", month: "short" })}</span>
              </div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className={cx("font-serif text-2xl font-semibold", over && "text-warn-600")}>{h.confirmedHeads}</span>
                <span className="text-xs text-muted">confirmed / {e.planned} planned</span>
              </div>
              <div className="text-xs text-muted">
                {h.invitedHeads} invited · {h.pending} pending · {h.maybe} maybe · {h.declined} declined
              </div>
              {Object.keys(h.dietary).length > 0 && (
                <div className="mt-1 text-[11px] text-muted">
                  {Object.entries(h.dietary)
                    .map(([k, v]) => `${k.replace("_", "-")} ${v}`)
                    .join(" · ")}
                  {h.needStay > 0 && ` · ${h.needStay} need stay`}
                </div>
              )}
              <button
                className="btn-ghost mt-1 px-0 py-0.5 text-xs"
                onClick={() => {
                  const text = `${e.name} (${e.date ?? "TBD"}) headcount: ${h.confirmedHeads} confirmed, ${h.maybe} maybe, ${h.pending} pending. Dietary: ${Object.entries(h.dietary).map(([k, v]) => `${k} ${v}`).join(", ") || "n/a"}.`;
                  navigator.clipboard?.writeText(text);
                  alert(`Headcount snapshot copied. Paste it to your caterer and venue:\n\n${text}`);
                }}
              >
                Share snapshot with caterer and venue
              </button>
            </div>
          );
        })}
      </section>

      <div className="flex flex-wrap items-center gap-2">
        {(["matrix", "list", "calls"] as const).filter(t => (t !== "calls" || demoCalls) && (t !== "list" || canAdd)).map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)} className={cx("rounded-full border px-3 py-1.5 text-sm", tab === t ? "border-maroon-600 bg-maroon-600 text-white" : "border-line bg-paper")}>
            {t === "matrix" ? "Who's invited to what" : t === "list" ? "Add or import guests" : "Simulate sample RSVPs"}
          </button>
        ))}
        <input className="input ml-auto w-44 py-1.5" placeholder="Search guests" value={filter.q} onChange={(e) => { setLimit(PAGE_SIZE); setFilter({ ...filter, q: e.target.value }); }} />
        <select className="input w-auto py-1.5" value={filter.side} onChange={(e) => { setLimit(PAGE_SIZE); setFilter({ ...filter, side: e.target.value }); }} aria-label="Side filter">
          <option value="">Both sides</option>
          <option value="bride">Bride side</option>
          <option value="groom">Groom side</option>
        </select>
      </div>

      {tab === "matrix" && (
        <section className="card motion-enter p-0 sm:p-0">
          <div className="overflow-x-auto rounded-t-[10px]">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="sticky top-0 bg-paper text-left text-xs text-muted">
              <tr>
                <th className="px-3 py-2">Guest</th>
                <th className="px-2">Side</th>
                {events.map((e) => (
                  <th key={e.id} className="px-2 text-center font-medium">
                    {e.name.split(" ")[0]}
                  </th>
                ))}
                <th className="px-2">Last call</th>
              </tr>
              {canToggleFamilies && groups.length > 0 && (
                <tr className="border-t border-line bg-ivory text-[11px]">
                  <td className="px-3 py-1" colSpan={2}>
                    Toggle a whole family:{" "}
                    <select id="grp" className="rounded border border-line bg-paper px-1" defaultValue={groups[0]}>
                      {groups.map((g) => (
                        <option key={g}>{g}</option>
                      ))}
                    </select>
                  </td>
                  {events.map((e) => (
                    <td key={e.id} className="text-center">
                      <button className="text-henna-600 hover:underline" onClick={() => toggle({ group: (document.getElementById("grp") as HTMLSelectElement).value, eventId: e.id, invited: true })}>
                        on
                      </button>{" "}
                      /{" "}
                      <button className="text-risk-600 hover:underline" onClick={() => toggle({ group: (document.getElementById("grp") as HTMLSelectElement).value, eventId: e.id, invited: false })}>
                        off
                      </button>
                    </td>
                  ))}
                  <td />
                </tr>
              )}
            </thead>
            <tbody>
              {shown.slice(0, limit).map((g) => (
                <tr key={g.id} className="border-t border-line">
                  <td className="px-3 py-2">
                    <div className="font-medium">
                      {g.name} {g.vip && <span className="text-marigold-500" title="VIP">★</span>}
                    </div>
                    <div className="text-xs text-muted">
                      {g.group} · {g.city}
                      {g.plusOnes > 0 && ` · +${g.plusOnes}`}
                      {g.doNotCall && " · do not call"}
                    </div>
                  </td>
                  <td className="px-2 text-xs capitalize">{g.side}</td>
                  {events.map((e) => {
                    const o = idx.get(`${g.id}:${e.id}`);
                    const invited = o?.invited ?? true;
                    const rsvp = o?.rsvp ?? "pending";
                    return (
                      <td key={e.id} className="px-2 text-center">
                        <button
                          disabled={!editable.has(g.id)}
                          onClick={() => toggle({ guestId: g.id, eventId: e.id, invited: !invited })}
                          className={cx(
                            "h-7 w-7 rounded-md text-xs",
                            !invited ? "border border-dashed border-line text-line" : rsvp === "confirmed" ? "bg-henna-600 text-white" : rsvp === "declined" ? "bg-line text-muted" : rsvp === "maybe" ? "bg-marigold-400 text-white" : "bg-maroon-50 text-maroon-700",
                          )}
                          title={invited ? `Invited · ${rsvp}. Click to un-invite.` : "Not invited. Click to invite."}
                          aria-label={`${g.name} ${e.name}: ${invited ? rsvp : "not invited"}`}
                        >
                          {!invited ? "–" : rsvp === "confirmed" ? (o?.attendingCount ?? 1 + g.plusOnes) : rsvp === "declined" ? "✕" : rsvp === "maybe" ? "?" : "•"}
                        </button>
                      </td>
                    );
                  })}
                  <td className="px-2">{g.lastCall && <Chip tone={OUTCOME[g.lastCall.outcome].tone}>{OUTCOME[g.lastCall.outcome].label}</Chip>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-rule px-3 py-2 text-sm">
            <span role="status">{shown.length ? `Showing ${Math.min(shown.length, limit)} of ${shown.length} guests` : "No guests match these filters"}</span>
            {shown.length > limit && <button className="btn-secondary" onClick={() => setLimit(n => n + PAGE_SIZE)}>Show more guests</button>}
          </div>
          <p className="px-3 py-2 text-xs text-muted">• invited, awaiting RSVP · number = confirmed people · ? maybe · ✕ declined · – not invited</p>
        </section>
      )}

      {tab === "list" && <AddGuests weddingId={weddingId} />}
      {demoCalls && tab === "calls" && <CallCampaign weddingId={weddingId} couple={couple} guests={guests} events={events} />}
    </div>
  );
}

function AddGuests({ weddingId }: { weddingId: string }) {
  const router = useRouter();
  const [g, setG] = useState({ name: "", phone: "", side: "bride", relation: "", group: "", city: "", dietary: "veg", plusOnes: 0, needsStay: false, vip: false, language: "en" });
  const [csv, setCsv] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <section className="grid gap-4 lg:grid-cols-2">
      <form
        className="card space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          await api(`/api/weddings/${weddingId}/guests`, "POST", { guests: [g] });
          setMsg(`Added ${g.name}`);
          setG({ ...g, name: "", phone: "" });
          router.refresh();
        }}
      >
        <SectionTitle title="Add a guest" />
        <div className="grid grid-cols-2 gap-2">
          <input required className="input" placeholder="Name" value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} />
          <input className="input" placeholder="Phone / WhatsApp" value={g.phone} onChange={(e) => setG({ ...g, phone: e.target.value })} />
          <select className="input" value={g.side} onChange={(e) => setG({ ...g, side: e.target.value })}>
            <option value="bride">Bride side</option>
            <option value="groom">Groom side</option>
            <option value="both">Both</option>
          </select>
          <input className="input" placeholder="Family / group" value={g.group} onChange={(e) => setG({ ...g, group: e.target.value })} />
          <input className="input" placeholder="Relation" value={g.relation} onChange={(e) => setG({ ...g, relation: e.target.value })} />
          <input className="input" placeholder="City" value={g.city} onChange={(e) => setG({ ...g, city: e.target.value })} />
          <select className="input" value={g.dietary} onChange={(e) => setG({ ...g, dietary: e.target.value })}>
            {["veg", "non_veg", "jain", "vegan", "halal"].map((d) => (
              <option key={d} value={d}>{d.replace("_", "-")}</option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm">
            Plus-ones <input type="number" min={0} className="input w-16" value={g.plusOnes} onChange={(e) => setG({ ...g, plusOnes: Number(e.target.value) })} />
          </label>
          <select className="input" value={g.language} onChange={(e) => setG({ ...g, language: e.target.value })} aria-label="Call language">
            <option value="en">Calls in English</option>
            <option value="hi">Calls in Hindi</option>
          </select>
          <div className="flex items-center gap-3 text-sm">
            <label className="flex items-center gap-1">
              <input type="checkbox" className="accent-maroon-600" checked={g.needsStay} onChange={(e) => setG({ ...g, needsStay: e.target.checked })} /> Needs stay
            </label>
            <label className="flex items-center gap-1">
              <input type="checkbox" className="accent-maroon-600" checked={g.vip} onChange={(e) => setG({ ...g, vip: e.target.checked })} /> VIP
            </label>
          </div>
        </div>
        <button className="btn-primary">Add guest</button>
        {msg && <span className="ml-2 text-sm text-henna-600">{msg}</span>}
      </form>
      <div className="card space-y-3">
        <SectionTitle title="Import CSV" sub="Columns: name, phone, side, relation, group, city, dietary, plusOnes. A header row is optional." />
        <textarea className="input min-h-36 font-mono text-xs" value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={"name,phone,side,relation,group,city,dietary,plusOnes\nAmit Verma,+919811111111,groom,cousin,Verma,Lucknow,veg,1"} />
        <button
          className="btn-secondary"
          disabled={!csv.trim()}
          onClick={async () => {
            const added = await api<Guest[]>(`/api/weddings/${weddingId}/guests`, "POST", { csv });
            setCsv("");
            setMsg(`Imported ${added.length} guests`);
            router.refresh();
          }}
        >
          Import
        </button>
        <p className="text-xs text-muted">Phone-contact import and a family invite link (where relatives add guests for your approval) are planned.</p>
      </div>
    </section>
  );
}

function CallCampaign({ weddingId, couple, guests, events }: { weddingId: string; couple: string; guests: Guest[]; events: Ev[] }) {
  const router = useRouter();
  const [eventIds, setEventIds] = useState(events.map((e) => e.id));
  const [who, setWho] = useState<"all" | "pending" | "bride" | "groom">("all");
  const [tested, setTested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Record<string, number> | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const targets = guests.filter((g) => !g.doNotCall && g.phone && (who === "all" || (who === "pending" ? !g.lastCall || ["no_answer", "callback", "maybe"].includes(g.lastCall.outcome) : g.side === who)));
  const evs = events.filter((e) => eventIds.includes(e.id));
  const script = `Namaste! I'm an automated calling assistant on behalf of ${couple}. Is this a good time for a 2-minute invitation call?\n\n${evs.map((e) => `• ${e.name} on ${e.date ?? "date TBA"}${e.time ? ` at ${e.time}` : ""}: will you be able to join?`).join("\n")}\n\nHow many people will be coming, including you? Any dietary needs? Do you need a stay or help with travel?\n\nThank you! The family will share venue details on WhatsApp.`;

  return (
    <section className="grid gap-4 lg:grid-cols-5">
      <div className="card space-y-4 lg:col-span-2">
        <SectionTitle title="RSVP call campaign" sub="This demo changes the sample wedding’s RSVPs. Use the Communication Hub to test without changing replies." />
        <div>
          <span className="label">Events to ask about</span>
          <div className="flex flex-wrap gap-1.5">
            {events.map((e) => {
              const on = eventIds.includes(e.id);
              return (
                <button key={e.id} onClick={() => setEventIds(on ? eventIds.filter((x) => x !== e.id) : [...eventIds, e.id])} className={cx("chip border px-2.5 py-1", on ? "border-maroon-600 bg-maroon-50 text-maroon-700" : "border-line text-muted")}>
                  {e.name}
                </button>
              );
            })}
          </div>
        </div>
        <label className="block">
          <span className="label">Who to call</span>
          <select className="input" value={who} onChange={(e) => setWho(e.target.value as typeof who)}>
            <option value="all">Everyone</option>
            <option value="pending">Only people without an answer</option>
            <option value="bride">Bride side</option>
            <option value="groom">Groom side</option>
          </select>
          <span className="text-xs text-muted">
            {targets.length} guests · {guests.filter((g) => g.doNotCall).length} on do-not-call skipped
          </span>
        </label>
        <div className="rounded-xl bg-ivory p-3 text-xs text-muted">
          This simulation runs immediately. No phone calls are placed.
        </div>
        <details className="rounded-xl border border-line p-3 text-sm">
          <summary className="cursor-pointer font-medium">Preview the script</summary>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-xs text-muted">{script}</pre>
        </details>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={() => { setTested(true); alert("Demo mode: a test call has been 'placed' to the couple's phone with this script."); }}>
            {tested ? "Test call done" : "Test call to us first"}
          </button>
          <button
            className="btn-primary"
            disabled={!tested || busy || !targets.length || !eventIds.length}
            title={!tested ? "Do a test call first" : ""}
            onClick={async () => {
              if (!confirm(`Replace sample RSVP answers for up to ${targets.length} guests across ${evs.length} events?`)) return;
              setBusy(true);
              const c = await api<{ results: Record<string, number> }>(`/api/weddings/${weddingId}/campaigns`, "POST", { eventIds, guestIds: targets.map((g) => g.id) });
              setResult(c.results);
              setBusy(false);
              router.refresh();
            }}
          >
            {busy ? "Calling…" : `Simulate ${targets.length} calls`}
          </button>
        </div>
        {result && (
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(result).map(([k, v]) => (
              <Chip key={k} tone={OUTCOME[k]?.tone}>
                {OUTCOME[k]?.label ?? k}: {v}
              </Chip>
            ))}
          </div>
        )}
        <p className="text-xs text-muted">Sample replies are visible to everyone using this demo wedding.</p>
      </div>
      <div className="card lg:col-span-3">
        <SectionTitle title="Call results" />
        <ul className="divide-y divide-line">
          {guests.filter((g) => g.lastCall).map((g) => (
            <li key={g.id} className="py-2">
              <button className="flex w-full items-center gap-2 text-left" onClick={() => setOpen(open === g.id ? null : g.id)}>
                <span className="flex-1 text-sm font-medium">{g.name}</span>
                <Chip tone={OUTCOME[g.lastCall!.outcome].tone}>{OUTCOME[g.lastCall!.outcome].label}</Chip>
              </button>
              <p className="text-xs text-muted">{g.lastCall!.summary}</p>
              {open === g.id && (
                <div className="mt-2 rounded-lg bg-ivory p-2 text-xs">
                  {g.lastCall!.transcript.map((l, i) => (
                    <p key={i} className={l.startsWith("Assistant") ? "text-maroon-700" : ""}>
                      {l}
                    </p>
                  ))}
                </div>
              )}
            </li>
          ))}
          {!guests.some((g) => g.lastCall) && <li className="py-4 text-sm text-muted">No calls yet.</li>}
        </ul>
      </div>
    </section>
  );
}
