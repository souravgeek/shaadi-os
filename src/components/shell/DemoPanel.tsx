"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Icon } from "../Icon";
import { setCookie } from "./TopBar";

const JUMPS: [string, number][] = [["12 months before", 365], ["6 months before", 180], ["Today (real date)", NaN], ["One week to go", 7], ["Wedding day", 0], ["Post-wedding (+10 days)", -10]];

/**
 * The Demo panel (Part A §4.2): collapsed by default, toggled by its tab or Shift+D. Only rendered
 * inside the shared sample weddings, never in a real workspace.
 */
export function DemoPanel({ weddingId, daysToGo, clock, present }: { weddingId: string; daysToGo?: number; clock: number; present: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.shiftKey && (e.key === "D" || e.key === "d") && !(e.target as HTMLElement)?.closest("input,textarea,select")) setOpen((o) => !o);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const run = async (label: string, fn: () => Promise<string>) => {
    setBusy(label);
    try {
      setMsg(await fn());
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy("");
    router.refresh();
  };
  const realDays = daysToGo !== undefined ? daysToGo + clock : undefined;
  if (present && !open) return null;
  return (
    <div className="fixed bottom-20 left-3 z-40 md:bottom-4">
      {!open ? (
        <button onClick={() => setOpen(true)} className="flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-medium shadow-sm" title="Demo panel (Shift+D)">
          <Icon name="wand" size={14} /> Demo
        </button>
      ) : (
        <div className="max-h-[75dvh] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-[10px] border border-line bg-paper p-4 shadow-xl" role="dialog" aria-label="Demo panel">
          <div className="flex items-center justify-between">
            <div className="font-serif text-lg">Demo panel</div>
            <button className="btn-ghost min-h-8 px-2" onClick={() => setOpen(false)} aria-label="Close demo panel"><Icon name="x" /></button>
          </div>
          <p className="text-xs text-muted">Sample data, shared by everyone and reset weekly. Personas are in the "Viewing as" menu at the top. Shift+D toggles this panel.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button className="btn-secondary text-xs" disabled={!!busy} onClick={() => run("v", async () => `${(await api<{ moved: string[] }>("/api/demo/simulate-vendors", "POST", { weddingId })).moved.length} vendor updates`)}>Simulate vendor replies</button>
            <button className="btn-secondary text-xs" disabled={!!busy} onClick={() => run("r", async () => `${(await api<{ changed: number }>(`/api/weddings/${weddingId}/rsvp-wave`, "POST")).changed} RSVPs came in`)}>Simulate RSVP wave</button>
          </div>
          {realDays !== undefined && (
            <div className="mt-4">
              <div className="label">Time travel {clock ? `(${clock > 0 ? "+" : ""}${clock} days)` : ""}</div>
              <div className="flex flex-wrap gap-1.5">
                {JUMPS.map(([label, target]) => (
                  <button key={label} className="chip border border-line px-2.5 py-1 hover:border-ink" onClick={() => { setCookie("tt", Number.isNaN(target) ? "0" : String(realDays - target)); router.refresh(); }}>{label}</button>
                ))}
              </div>
              <p className="mt-1 text-xs text-muted">Moves "today" for tasks, nudges and payments due. Only applies inside sample weddings.</p>
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button className="btn-secondary text-xs" onClick={() => { setCookie("present", present ? "" : "1"); setOpen(false); router.refresh(); }}><Icon name="present" size={14} />{present ? "Stop presenting" : "Present"}</button>
            <button className="btn-ghost text-xs" disabled={!!busy} onClick={() => confirm("Reset both sample weddings to their seeded state?") && run("x", async () => { await api("/api/demo/reset", "POST"); setCookie("tt", "0"); return "Sample weddings reset"; })}><Icon name="reset" size={14} />Reset demo</button>
          </div>
          {(busy || msg) && <p role="status" className="mt-2 text-xs text-muted">{busy ? "Working…" : msg}</p>}
        </div>
      )}
    </div>
  );
}
