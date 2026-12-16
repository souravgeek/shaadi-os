"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { Icon } from "./Icon";

const AREAS = ["Onboarding", "Events", "Vendors", "Guests and calls", "Menu", "Rooms and travel", "Budget and payments", "Tasks and rituals", "Day-of", "Assistant", "Something else"];

/** Persistent feedback tab at the screen edge (Part B §19). Never pops up over content. */
export function FeedbackTab() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [err, setErr] = useState("");
  const [f, setF] = useState({ type: "idea", area: "", message: "", contact: "", website: "" });
  if (path?.startsWith("/rsvp")) return null;
  const weddingId = path?.match(/\/w\/(wed_[\w]+)/)?.[1];
  const preArea = path?.includes("/menu") ? "Menu" : path?.includes("/guests") ? "Guests and calls" : path?.includes("/budget") ? "Budget and payments" : path?.includes("/vendors") ? "Vendors" : path?.includes("/events") ? "Events" : path?.includes("/onboarding") ? "Onboarding" : "";
  return (
    <>
      <button
        onClick={() => { setOpen(true); setState("idle"); setF((x) => ({ ...x, area: x.area || preArea })); }}
        className="fixed right-0 top-1/2 z-40 hidden -translate-y-1/2 origin-bottom-right -rotate-90 rounded-t-md border border-b-0 border-line bg-paper px-3 py-1.5 text-xs font-medium text-ink shadow-sm md:block"
        style={{ transform: "translateY(-50%) rotate(-90deg) translateX(50%)" }}
      >
        Feedback
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Send feedback" onClick={() => setOpen(false)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              setState("sending");
              try {
                await api("/api/feedback", "POST", { ...f, area: f.area || "Something else", route: path, weddingId });
                setState("sent");
                setF({ type: "idea", area: "", message: "", contact: "", website: "" });
              } catch (x) {
                setErr((x as Error).message);
                setState("error");
              }
            }}
            className="w-full max-w-md rounded-t-2xl bg-paper p-5 sm:rounded-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl">Tell us what to fix or build</h2>
              <button type="button" className="btn-ghost px-2" onClick={() => setOpen(false)} aria-label="Close">
                <Icon name="x" />
              </button>
            </div>
            {state === "sent" ? (
              <div className="py-6 text-sm">
                <p className="font-medium">Thank you. We read every note.</p>
                <p className="mt-1 text-muted">Good ideas go on the <a className="text-maroon-700 underline" href="/ideas">public ideas board</a> after a quick review.</p>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Type">
                  {[["idea", "Idea"], ["problem", "Problem"], ["confusing", "Confusing"], ["compliment", "Compliment"], ["tradition", "Add my tradition"]].map(([v, l]) => (
                    <button type="button" key={v} role="radio" aria-checked={f.type === v} onClick={() => setF({ ...f, type: v })} className={`chip border px-3 py-1 ${f.type === v ? "border-maroon-600 bg-maroon-50 text-maroon-700" : "border-line"}`}>{l}</button>
                  ))}
                </div>
                <label className="block">
                  <span className="label">Which part of the app?</span>
                  <select className="input" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })}>
                    <option value="">Choose…</option>
                    {AREAS.map((a) => <option key={a}>{a}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="label">{f.type === "tradition" ? "Your religion, community, region, and the key events and rituals" : "What happened, or what would help?"}</span>
                  <textarea className="input min-h-28" required minLength={5} maxLength={2000} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
                </label>
                <label className="block">
                  <span className="label">Email or phone, if you'd like a reply (optional)</span>
                  <input className="input" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} />
                </label>
                <input tabIndex={-1} autoComplete="off" className="hidden" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} aria-hidden />
                <p className="text-xs text-muted">We attach the page you're on and your language. No guest names or numbers.</p>
                {state === "error" && <p className="text-sm text-risk-600">{err}</p>}
                <button className="btn-primary w-full" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send"}</button>
              </div>
            )}
          </form>
        </div>
      )}
    </>
  );
}
