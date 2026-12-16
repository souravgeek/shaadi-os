"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { cx } from "@/lib/format";

type Ev = { id: string; name: string; when: string; where: string; dress?: string; current?: string };

export function RsvpForm({ token, people, events, initial }: { token: string; people: number; events: Ev[]; initial: { needsStay: boolean; arrival: string; departure: string; travelMode: string; dietary: string } }) {
  const [ans, setAns] = useState<Record<string, { rsvp: "confirmed" | "declined" | "maybe"; attending: number }>>(Object.fromEntries(events.map((e) => [e.id, { rsvp: (e.current === "declined" || e.current === "maybe" ? e.current : "confirmed") as "confirmed", attending: people }])));
  const [extra, setExtra] = useState(initial);
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [err, setErr] = useState("");
  if (state === "done") return <div className="mt-8 rounded-[10px] bg-henna-100 p-5 text-henna-600"><p className="font-serif text-2xl">Thank you!</p><p className="mt-1 text-sm">Your reply is with the family. You can open this link again to change it.</p></div>;
  return (
    <form className="mt-8 space-y-6" onSubmit={async (e) => {
      e.preventDefault();
      setState("sending");
      try {
        await api(`/api/rsvp/${token}`, "POST", { answers: Object.entries(ans).map(([eventId, a]) => ({ eventId, ...a })), extra: { ...extra, needsStay: extra.needsStay } });
        setState("done");
      } catch (x) {
        setErr((x as Error).message);
        setState("error");
      }
    }}>
      {events.map((e) => (
        <fieldset key={e.id} className="border-t border-rule pt-4">
          <legend className="font-serif text-xl">{e.name}</legend>
          <p className="text-sm text-muted">{e.when} · {e.where}{e.dress ? ` · ${e.dress}` : ""}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(["confirmed", "maybe", "declined"] as const).map((r) => (
              <button type="button" key={r} aria-pressed={ans[e.id].rsvp === r} onClick={() => setAns({ ...ans, [e.id]: { ...ans[e.id], rsvp: r } })} className={cx("min-h-11 rounded-full border px-4 text-sm", ans[e.id].rsvp === r ? "border-ink bg-ink text-ivory" : "border-line")}>
                {r === "confirmed" ? "We'll be there" : r === "maybe" ? "Not sure yet" : "Can't come"}
              </button>
            ))}
          </div>
          {ans[e.id].rsvp === "confirmed" && people > 1 && (
            <label className="mt-3 flex items-center gap-2 text-sm">How many of you? <input type="number" min={1} max={people} className="input w-20" value={ans[e.id].attending} onChange={(x) => setAns({ ...ans, [e.id]: { ...ans[e.id], attending: Number(x.target.value) } })} /> of {people}</label>
          )}
        </fieldset>
      ))}
      <fieldset className="border-t border-rule pt-4">
        <legend className="font-serif text-xl">Travel and stay</legend>
        <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={extra.needsStay} onChange={(x) => setExtra({ ...extra, needsStay: x.target.checked })} /> We need a room</label>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label><span className="label">Arriving</span><input type="date" className="input" value={extra.arrival} onChange={(x) => setExtra({ ...extra, arrival: x.target.value })} /></label>
          <label><span className="label">Leaving</span><input type="date" className="input" value={extra.departure} onChange={(x) => setExtra({ ...extra, departure: x.target.value })} /></label>
          <label><span className="label">Coming by</span>
            <select className="input" value={extra.travelMode} onChange={(x) => setExtra({ ...extra, travelMode: x.target.value })}>
              <option value="">Choose</option><option value="flight">Flight</option><option value="train">Train</option><option value="car">Car</option><option value="bus">Bus</option>
            </select>
          </label>
        </div>
        <label className="mt-3 block"><span className="label">Food preference</span>
          <select className="input" value={extra.dietary} onChange={(x) => setExtra({ ...extra, dietary: x.target.value })}>
            <option value="">No preference</option><option value="veg">Vegetarian</option><option value="non_veg">Non-vegetarian</option><option value="jain">Jain</option><option value="vegan">Vegan</option>
          </select>
        </label>
      </fieldset>
      {state === "error" && <p className="text-sm text-risk-600" role="alert">{err}</p>}
      <button className="btn-primary min-h-12 w-full text-base" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send our reply"}</button>
    </form>
  );
}
