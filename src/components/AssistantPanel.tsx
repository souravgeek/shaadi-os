"use client";

import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { AssistantReply, ProposedAction } from "@/server/assistant";
import { api } from "@/lib/api";
import { Icon } from "./Icon";
import { cx } from "@/lib/format";

type Turn = { role: "user" | "assistant"; content: string; reply?: AssistantReply };

// Starter prompts per screen (Part A §10).
const STARTERS: Record<string, string[]> = {
  home: ["What should we do next?", "What's at risk this month?", "Plan my Mehendi on a 2 lakh budget"],
  guests: ["Who hasn't responded and is flying in?", "How many Jain guests are coming to the Sangeet?", "Add a task to send RSVP links"],
  menu: ["Suggest a Jain menu for the Haldi under ₹1,400 a plate", "Why is catering over budget?", "What do we need for a halal kitchen?"],
  budget: ["What if we cut 50 guests from the Sangeet?", "Why is my catering over budget?", "Who still has to pay what?"],
  vendors: ["Find a caterer under 8 lakh", "What should I ask a venue before booking?", "Compare my shortlisted caterers"],
  events: ["What is Saptapadi?", "Is our Sangeet too late for an outdoor venue?", "Which events can we drop to save money?"],
  checklist: ["What do we need for Saptapadi?", "What's overdue?", "Add a task to book the ghodi"],
};

export function AssistantPanel({ weddingId }: { weddingId: string }) {
  const router = useRouter();
  const path = usePathname() ?? "";
  const page = path.split("/")[3] ?? "home";
  const starters = STARTERS[page] ?? STARTERS.home;
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Record<string, string>>({});
  const end = useRef<HTMLDivElement>(null);

  async function send(text: string) {
    if (!text.trim() || busy) return;
    const next: Turn[] = [...turns, { role: "user", content: text }];
    setTurns(next);
    setInput("");
    setBusy(true);
    try {
      const reply = await api<AssistantReply>(`/api/weddings/${weddingId}/assistant`, "POST", { history: next.map(({ role, content }) => ({ role, content })), page });
      setTurns([...next, { role: "assistant", content: reply.text, reply }]);
    } catch (e) {
      setTurns([...next, { role: "assistant", content: `Sorry, something went wrong: ${(e as Error).message}` }]);
    } finally {
      setBusy(false);
      setTimeout(() => end.current?.scrollIntoView({ behavior: "smooth" }), 50);
    }
  }

  async function confirm(key: string, action: ProposedAction) {
    if (action.tool === "create_lead" && !window.confirm(`${action.label}?\n\nYour primary contact's name and phone number will be shared with this vendor for this enquiry only.`)) return;
    try {
      await api(`/api/weddings/${weddingId}/assistant/confirm`, "POST", { action });
      setDone({ ...done, [key]: "Done" });
      router.refresh();
    } catch (e) {
      setDone({ ...done, [key]: (e as Error).message });
    }
  }

  return (
    <>
      <button onClick={() => setOpen(!open)} className="fixed bottom-20 right-4 z-40 flex items-center gap-2 rounded-full bg-maroon-600 p-3 md:px-4 text-sm font-medium text-white shadow-lg hover:bg-maroon-700 md:bottom-6" aria-expanded={open}>
        <Icon name={open ? "x" : "sparkle"} size={19} />
        <span className="max-md:sr-only">{open ? "Close" : "Ask the assistant"}</span>
      </button>
      {open && (
        <div className="fixed inset-x-2 bottom-36 z-40 flex max-h-[70vh] flex-col rounded-2xl border border-line bg-paper shadow-2xl sm:inset-x-auto sm:right-4 sm:w-[400px] md:bottom-20" role="dialog" aria-label="Planning assistant">
          <div className="border-b border-line px-4 py-3">
            <div className="flex items-center justify-between font-serif font-semibold">Planning assistant
              <button className="btn-ghost" aria-label="Close assistant" onClick={() => setOpen(false)}><Icon name="x" /></button>
            </div>
            <div className="text-xs text-muted">Knows your plan. It suggests actions, and you confirm each one before anything happens.</div>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm">
            {!turns.length && (
              <div className="flex flex-wrap gap-1.5">
                {starters.map((s) => (
                  <button key={s} onClick={() => send(s)} className="chip border border-line px-2.5 py-1 text-muted hover:border-maroon-500">
                    {s}
                  </button>
                ))}
              </div>
            )}
            {turns.map((t, i) => (
              <div key={i} className={cx("max-w-[90%] whitespace-pre-wrap rounded-2xl px-3 py-2", t.role === "user" ? "ml-auto bg-maroon-600 text-white" : "bg-ivory")}>
                {t.content.replace(/\*\*(.+?)\*\*/g, "$1")}
                {t.reply?.actions.map((a, j) => {
                  const key = `${i}:${j}`;
                  return (
                    <div key={key} className="mt-2">
                      {done[key] ? (
                        <span className="text-xs text-henna-600">{done[key]}</span>
                      ) : (
                        <button className="btn-primary px-3 py-1 text-xs" onClick={() => confirm(key, a)}>
                          Confirm: {a.label}
                        </button>
                      )}
                    </div>
                  );
                })}
                {t.reply && t.reply.sources.length > 0 && <div className="mt-1 text-[11px] text-muted">Sources: {t.reply.sources.join(" · ")}</div>}
              </div>
            ))}
            {busy && <div className="text-xs text-muted">Thinking…</div>}
            <div ref={end} />
          </div>
          <form className="flex gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask in English or Hinglish…" aria-label="Message" />
            <button className="btn-primary" disabled={busy}>Send</button>
          </form>
        </div>
      )}
    </>
  );
}
