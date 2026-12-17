"use client";

import { useEffect, useRef, useState } from "react";
import { defaultDraft, dueOn, isCall, isPlanner, message, milestones, plan, templates,
  type Brief, type Draft, type HubState, type Schedule, type Template } from "@/domain/communications";
import { addDays } from "@/domain/dates";
import { api } from "@/lib/api";
import { cx, fmtDay } from "@/lib/format";
import { Icon } from "../Icon";
import { DeliveryReports } from "./DeliveryReports";

const tabs = [
  ["whatsapp", "WhatsApp", "message"], ["calls", "AI Calls", "phone"],
  ["automations", "Automations", "clock"], ["reports", "Delivery Reports", "clipboard"],
] as const;
type Tab = typeof tabs[number][0];
type Submit = (action: { action: "test"; draft: Draft } | { action: "save"; schedule: Schedule } | { action: "rehearse"; date: string }) => Promise<void>;

export function CommunicationHub({ data, initial, initialTab }: { data: Brief; initial: HubState; initialTab?: string }) {
  const [tab, setTab] = useState<Tab>(tabs.find(([id]) => id === initialTab)?.[0] ?? "whatsapp");
  const [hub, setHub] = useState(initial);
  const [schedule, setSchedule] = useState(initial.schedule);
  const [whatsapp, setWhatsApp] = useState(() => defaultDraft(data, "progress"));
  const [calls, setCalls] = useState(() => defaultDraft(data, "call"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);

  function select(next: Tab) {
    setError("");
    setNotice("");
    setTab(next);
    window.history.replaceState(null, "", `?tab=${next}`);
  }

  const submit: Submit = async action => {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api<HubState>(`/api/weddings/${data.id}/communications`, "POST", action);
      setHub(result);
      if (action.action === "save") {
        setSchedule(result.schedule);
        setNotice("Test schedule saved.");
      } else {
        select("reports");
        setNotice("Simulation complete. No one was contacted and RSVPs are unchanged.");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      heading.current?.scrollIntoView({ block: "start" });
    }
  };

  return (
    <div className="pb-14">
      <header className="mb-5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="scroll-mt-24 font-serif text-3xl" ref={heading}>Communication Hub</h1>
          <span className="chip bg-warn-100 text-warn-600"><Icon name="shield" size={14} /> Test mode</span>
        </div>
        <p className="mt-1 text-sm text-muted">Rehearse updates and invitations for {data.couple}. No messages or calls go out.</p>
      </header>
      <nav aria-label="Communication channels" className="mb-6 grid grid-cols-2 border-b border-line sm:flex sm:gap-4">
        {tabs.map(([id, label, icon]) => (
          <button key={id} aria-pressed={id === tab} disabled={busy} onClick={() => select(id)}
            className={cx("flex min-h-11 items-center justify-center gap-2 border-b-2 px-1 text-sm font-medium sm:px-3",
              tab === id ? "border-maroon-600 bg-maroon-50 text-maroon-700 sm:bg-transparent" : "border-transparent text-muted hover:text-ink")}>
            <Icon name={icon} size={17} />{label}
          </button>
        ))}
      </nav>
      {error && <p role="alert" className="mb-4 rounded-lg bg-risk-100 p-3 text-sm text-risk-600">{error}</p>}
      {notice && <p role="status" className="motion-enter mb-4 flex items-center gap-2 rounded-lg bg-henna-100 p-3 text-sm text-henna-600"><Icon name="check" />{notice}</p>}
      <div key={tab} className="motion-enter">
        {tab === "reports" ? <DeliveryReports data={data} reports={hub.reports} start={() => select("whatsapp")} />
          : tab === "automations" ? <Automations data={data} saved={hub.schedule} schedule={schedule} change={setSchedule} busy={busy} submit={submit} />
          : <Composer data={data} draft={tab === "calls" ? calls : whatsapp} change={tab === "calls" ? setCalls : setWhatsApp} busy={busy} submit={submit} />}
      </div>
    </div>
  );
}

type Actions = { data: Brief; busy: boolean; submit: Submit };
function Composer({ data, draft, change, busy, submit }: Actions & { draft: Draft; change: (d: Draft) => void }) {
  const planner = isPlanner(draft.template);
  const call = isCall(draft.template);
  const [preview, setPreview] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const { targets, skipped } = plan(data, draft);
  const target = targets.find(t => t.person.id === preview) ?? targets[0];
  const text = target ? message(data, draft, target) : "";
  const update = (patch: Partial<Draft>) => change({ ...draft, ...patch });
  const choose = (template: Template) => change({ ...defaultDraft(data, template), language: draft.language });
  const group = call ? "calls" : planner ? "team" : "guests";
  const options = milestones.filter(m => isCall(m.template) === call && isPlanner(m.template) === planner);
  const exclusions = Object.entries(skipped).map(([reason, count]) => `${reason} (${count})`).join(" · ");
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_1fr]">
      <div className="space-y-5">
        <div>
          <h2 className="font-serif text-2xl">{call ? "Plan an invitation call" : "Create an update"}</h2>
          <p className="mt-1 text-sm text-muted">{call ? "The assistant asks about attendance, meals, travel and rooms." : "Each recipient gets a personalised preview from your plan."}</p>
        </div>
        {!call && <div className="flex gap-1 rounded-lg bg-rule p-1">
          {(["team", "guests"] as const).map(g => <button key={g} aria-pressed={g === group}
            className={cx("min-h-10 flex-1 rounded-md text-sm font-medium", group === g ? "bg-paper text-maroon-700 shadow-sm" : "text-muted")}
            onClick={() => { if (g !== group) choose(g === "team" ? "progress" : "invite"); }}>
            {g === "team" ? "Planning team" : "Wedding guests"}
          </button>)}
        </div>}
        <label className="block"><span className="label">{call ? "Call purpose" : "Message type"}</span>
          <select className="input" value={draft.template} onChange={e => choose(e.target.value as Template)}>
            {options.map(m => <option key={m.template} value={m.template}>{templates[m.template]}</option>)}
          </select>
        </label>
        <div className={cx("grid gap-3", call && "sm:grid-cols-2")}>
          <label><span className="label">Audience</span>
            <select className="input" value={draft.audience} onChange={e => update({ audience: e.target.value as Draft["audience"] })}>
              <option value="all">{planner ? "Everyone planning" : draft.template === "followup" ? "All pending replies" : draft.template === "thanks" ? "Confirmed guests" : "All invited guests"}</option>
              {planner ? <><option value="couple">Couple only</option><option value="team">Team excluding couple</option></> :
                <>{draft.template !== "thanks" && draft.template !== "followup" && <option value="pending">Pending or maybe</option>}<option value="bride">Bride’s side</option><option value="groom">Groom’s side</option></>}
            </select>
          </label>
          {call && <label><span className="label">Script language</span>
            <select className="input" value={draft.language} onChange={e => update({ language: e.target.value as Draft["language"] })}>
              <option value="auto">Guest preference</option><option value="en">English</option><option value="hi">Hindi</option>
            </select>
          </label>}
        </div>
        {!planner && <fieldset>
          <legend className="label">Events</legend>
          <div className="flex flex-wrap gap-2">
            {data.events.map(e => {
              const checked = draft.eventIds.includes(e.id);
              return <button key={e.id} aria-pressed={checked} className={cx("inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-sm", checked ? "border-maroon-600 bg-maroon-50 text-maroon-700" : "border-line bg-paper")}
                onClick={() => update({ eventIds: checked ? draft.eventIds.filter(id => id !== e.id) : [...draft.eventIds, e.id] })}>
                <Icon name={checked ? "check" : "plus"} size={14} />{e.name}
              </button>;
            })}
          </div>
          <p className="mt-2 text-xs text-muted">Only events each person is invited to are included. One recipient per number.</p>
        </fieldset>}
        <label className="block"><span className="label">Personal note (optional)</span>
          <textarea className="input resize-y" rows={2} maxLength={300} value={draft.note} onChange={e => update({ note: e.target.value })} placeholder="A few words from the couple…" />
        </label>
        <div className="border-t border-line pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm"><strong className="font-serif text-2xl tnum">{targets.length}</strong> eligible {targets.length === 1 ? "recipient" : "recipients"}</span>
            <button disabled={busy || !target} className="btn-primary" onClick={() => dialog.current?.showModal()}>Review test <Icon name="arrow" /></button>
          </div>
          {exclusions && <p className="mt-2 text-xs text-muted">{exclusions}</p>}
        </div>
      </div>
      <section className="min-w-0 rounded-2xl border border-line bg-paper p-4 sm:p-5">
        <h2 className="mb-3 flex items-center gap-2 font-serif text-xl"><Icon name={call ? "phone" : "message"} size={19} />{call ? "Call preview" : "WhatsApp preview"}</h2>
        {target ? <>
          <label className="block"><span className="label">Preview for</span>
            <select className="input" value={target.person.id} onChange={e => setPreview(e.target.value)}>
              {targets.map(t => <option key={t.person.id} value={t.person.id}>{t.person.name}</option>)}
            </select>
          </label>
          <div key={target.person.id + draft.template} className="motion-enter mt-4 overflow-hidden rounded-xl">
            <div className={cx("flex items-center gap-3 p-4 text-white", call ? "bg-maroon-700" : "bg-[#235d50]")}>
              <span className="grid size-10 shrink-0 place-content-center rounded-full bg-white/15"><Icon name={call ? "phone" : "flower"} size={22} /></span>
              <div className="min-w-0"><div className="truncate font-serif text-lg">{data.couple}</div><p className="text-xs opacity-85">{call ? "Automated invitation · test script" : "Wedding updates · preview"}</p></div>
            </div>
            <div className={cx("p-4", call ? "bg-maroon-50" : "bg-henna-100")}>
              <p className="rounded-xl rounded-tl-none bg-paper p-4 text-sm leading-relaxed whitespace-pre-line shadow-sm [overflow-wrap:anywhere]">{text}</p>
            </div>
          </div>
          {call && <VoicePreview key={text} text={text} hindi={draft.language === "hi" || (draft.language === "auto" && target.person.language === "hi")} />}
        </> : <p className="rounded-xl bg-ivory p-6 text-sm text-muted">{!planner && !draft.eventIds.length ? "Select an event to preview." : "No eligible recipients. Check contact numbers, invitations or the selected audience."}</p>}
      </section>
      <dialog ref={dialog} aria-labelledby="test-title" className="m-auto max-h-[80dvh] w-[min(92vw,28rem)] rounded-2xl bg-paper p-6 text-ink shadow-xl backdrop:bg-ink/40">
        <h2 id="test-title" className="font-serif text-2xl">Review test</h2>
        <p className="my-3 text-sm">{templates[draft.template]} · {targets.length} recipients</p>
        <ul className="max-h-48 divide-y divide-rule overflow-auto text-sm">{targets.map(({ person, events }) => <li className="py-2" key={person.id}>{person.name}{!!events.length && <span className="block text-xs text-muted">{events.map(e => e.name).join(", ")}</span>}</li>)}</ul>
        <p className="my-4 text-sm text-muted">This test assumes opt-in. It saves simulated outcomes only. No one is contacted or charged.</p>
        <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="btn-primary" disabled={busy || !target} onClick={() => { dialog.current?.close(); void submit({ action: "test", draft }); }}>Run simulation</button>
        </div>
      </dialog>
    </div>
  );
}

function VoicePreview({ text, hindi }: { text: string; hindi: boolean }) {
  const [playing, setPlaying] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const active = useRef<SpeechSynthesisUtterance | null>(null);
  useEffect(() => () => {
    if (active.current) {
      active.current.onend = active.current.onerror = null;
      window.speechSynthesis.cancel();
    }
  }, []);
  function listen() {
    const synth = window.speechSynthesis;
    if (playing) { synth.cancel(); setPlaying(false); return; }
    const voice = synth?.getVoices().find(v => v.localService && v.lang.startsWith(hindi ? "hi" : "en"));
    if (!voice) { setUnavailable(true); return; }
    const speech = new SpeechSynthesisUtterance(text);
    speech.voice = voice;
    speech.lang = voice.lang;
    speech.onend = () => setPlaying(false);
    speech.onerror = () => { setPlaying(false); setUnavailable(true); };
    active.current = speech;
    setPlaying(true);
    setUnavailable(false);
    synth.speak(speech);
  }
  return <div className="mt-3 text-sm">
    <button className="btn-secondary w-full" onClick={listen}><Icon name={playing ? "x" : "phone"} />{playing ? "Stop playback" : "Listen on this device"}</button>
    <p role="status" className="mt-2 text-xs text-muted">{unavailable ? "No matching local voice is available. You can still review the script above." : "Hindi and English scripts available. Other preferences use English."}</p>
  </div>;
}

function Automations({ data, saved, schedule, change, busy, submit }: Actions & { saved: Schedule; schedule: Schedule; change: (s: Schedule) => void }) {
  const [date, setDate] = useState(data.today);
  const dirty = schedule.hour !== saved.hour || schedule.enabled.join() !== saved.enabled.join();
  const due = dueOn(data, schedule, date);
  const toggle = (t: Template) => {
    const enabled = schedule.enabled.includes(t) ? schedule.enabled.filter(x => x !== t) : [...schedule.enabled, t];
    change({ ...schedule, enabled });
  };
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_320px]">
      <section>
        <h2 className="font-serif text-2xl">Wedding timeline</h2>
        <p className="mt-1 text-sm text-muted">Daily reminders run through the wedding day. Guest invitations follow your wedding date.</p>
        <div className="mt-4 divide-y divide-rule">
          {milestones.map(({ template, offset, description }) => {
            const enabled = schedule.enabled.includes(template);
            const when = offset !== undefined && data.mainDate ? addDays(data.mainDate, offset) : undefined;
            return (
              <div key={template} className="flex items-center gap-3 py-3">
                <span className={cx("grid size-9 shrink-0 place-items-center rounded-full", isCall(template) ? "bg-maroon-100 text-maroon-700" : "bg-henna-100 text-henna-600")}>
                  <Icon name={isCall(template) ? "phone" : "message"} />
                </span>
                <div className="min-w-0 flex-1 text-sm">
                  <div className="font-semibold">{templates[template]}</div>
                  <p className="text-xs text-muted">{description}</p>
                  {when ? <button className="mt-1 text-xs text-maroon-700 underline underline-offset-2" onClick={() => setDate(when)}>{fmtDay(when)} · {Math.abs(offset!)} {Math.abs(offset!) === 1 ? "day" : "days"} {offset! < 0 ? "before" : "after"}</button>
                    : <p className="mt-1 text-xs text-maroon-700">{offset === undefined ? "Daily" : "Waiting for wedding date"}</p>}
                </div>
                <button role="switch" aria-label={templates[template]} aria-checked={enabled} disabled={busy}
                  onClick={() => toggle(template)} className="grid min-h-11 place-items-center">
                  <span className={cx("flex h-6 w-11 items-center rounded-full px-0.5 transition-colors", enabled ? "bg-maroon-600" : "bg-line")}>
                    <span className={cx("size-5 rounded-full bg-white shadow-sm transition-transform", enabled && "translate-x-5")} />
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>
      <div className="space-y-4 lg:sticky lg:top-24">
        <section className="card space-y-3">
          <h2 className="font-serif text-xl">Test schedule</h2>
          <label className="block"><span className="label">Time in India</span>
            <select className="input" disabled={busy} value={schedule.hour} onChange={e => change({ ...schedule, hour: Number(e.target.value) })}>
              {Array.from({ length: 10 }, (_, i) => <option key={i} value={10+i}>{10+i}:00 IST</option>)}
            </select>
          </label>
          <p className="text-xs text-muted">Uses default messages and all eligible recipients. Background tests require a configured scheduler. No live delivery.</p>
          <button className="btn-primary w-full" disabled={!dirty || busy} onClick={() => submit({ action: "save", schedule })}>Save schedule ({schedule.enabled.length})</button>
        </section>
        <section className="card space-y-3">
          <h2 className="font-serif text-xl">Rehearse a day</h2>
          <label className="block"><span className="label">Test date</span>
            <input type="date" className="input min-w-0" value={date} onChange={e => setDate(e.target.value)} />
          </label>
          <ul className="space-y-2 text-sm">{date && due.map(m => <li key={m.template} className="flex justify-between gap-2">
            {templates[m.template]}<span className="tnum">{plan(data, defaultDraft(data, m.template)).targets.length}</span>
          </li>)}</ul>
          <p className="text-xs text-muted">{dirty ? "Save changes to rehearse this schedule." : due.length ? "Recipient counts use your current plan. Rehearsals leave the schedule unchanged." : "No tests scheduled for this date. Pick a date from the timeline."}</p>
          <button className="btn-secondary w-full" disabled={busy || !date || dirty || !due.length} onClick={() => submit({ action: "rehearse", date })}>Simulate this day</button>
        </section>
      </div>
    </div>
  );
}
