"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { cx } from "@/lib/format";
import { cardLines, formats, initialCard, themes, type Card, type Format, type Occasion } from "./design";
import { drawCard } from "./draw";

type Props = { weddingId: string; names: string; occasions: Occasion[] };

export function CardMaker({ weddingId, names, occasions }: Props) {
  const [kind, setKind] = useState<Format>("Invitation");
  const [eventId, setEventId] = useState("");
  const usesEvent = kind === "Invitation" || kind === "Save the date";
  const event = occasions.find(e => usesEvent && e.id === eventId) ?? occasions[0];
  const storageKey = JSON.stringify(["taiyaari.cards.v1", weddingId, kind, event.id]);
  return (
    <div className="space-y-5">
      <h1 className="font-serif text-3xl">Invitations &amp; cards</h1>
      <div className="flex flex-wrap gap-2">
        {formats.map(format => (
          <button key={format} aria-pressed={kind === format} onClick={() => setKind(format)}
            className={cx("btn-secondary", kind === format && "border-maroon-600 bg-maroon-600 text-white")}>
            {format}
          </button>
        ))}
      </div>
      <Editor key={storageKey} storageKey={storageKey} kind={kind} defaults={initialCard(kind, event, names)}>
        {usesEvent && (
          <label className="block">
            <span className="label">Use details from</span>
            <select className="input" value={event.id} onChange={e => setEventId(e.target.value)}>
              {occasions.map(o => <option key={o.id} value={o.id}>{o.id ? o.name : "Wedding overview"}</option>)}
            </select>
          </label>
        )}
      </Editor>
    </div>
  );
}

function Editor({ storageKey, kind, defaults, children }: {
  storageKey: string; kind: Format; defaults: Card; children: React.ReactNode;
}) {
  const [card, setCard] = useState(defaults);
  const [status, setStatus] = useState("");
  const [storageError, setStorageError] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (Object.keys(defaults).every(k => typeof draft[k] === "string") && Object.hasOwn(themes, draft.theme)) {
        setCard(draft);
      }
    } catch {
      setStorageError(true);
    }
  }, [storageKey]); // The parent remounts the editor for each format and occasion.

  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (ctx) drawCard(ctx, card);
  }, [card]);

  function update(next: Card) {
    setStatus("");
    setCard(next);
    try {
      if (next === defaults) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }
  const text = Object.values(cardLines(card)).filter(line => line.trim()).join("\n");
  function download() {
    if (!canvas.current) return;
    const link = document.createElement("a");
    link.download = kind.toLowerCase().replaceAll(" ", "-") + ".png";
    link.href = canvas.current.toDataURL("image/png");
    link.click();
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Wording copied.");
    } catch {
      setStatus("Clipboard unavailable. Select and copy the text below.");
    }
  }
  function field(key: Exclude<keyof Card, "theme" | "message">, label: string, maxLength = 80) {
    return (
      <label className="block min-w-0">
        <span className="label">{label}</span>
        <input className="input min-w-0" type={key === "date" || key === "time" ? key : "text"}
          maxLength={maxLength} value={card[key]} onChange={e => update({ ...card, [key]: e.target.value })} />
      </label>
    );
  }
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section className="min-w-0 space-y-3">
        {children}
        <fieldset>
          <legend className="label">Colour palette</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(themes) as Card["theme"][]).map(theme => (
              <button key={theme} aria-pressed={theme === card.theme} onClick={() => update({ ...card, theme })}
                className={cx("btn-secondary px-2", theme === card.theme && "ring-2 ring-maroon-600")}>
                <span className="size-4 rounded-full" style={{ background: themes[theme].bloom, border: `4px solid ${themes[theme].ink}` }} />
                {theme}
              </button>
            ))}
          </div>
        </fieldset>
        {field("title", "Heading", 50)}
        {field("names", "Names")}
        <label className="block">
          <span className="label">Message</span>
          <textarea className="input" rows={3} maxLength={240} value={card.message} onChange={e => update({ ...card, message: e.target.value })} />
        </label>
        {field("event", "Occasion")}
        <div className="grid grid-cols-2 gap-3">{field("date", "Date")}{field("time", "Time")}</div>
        {field("venue", "Venue or address", 140)}
        {field("note", "Closing line or RSVP details", 120)}
        <p className="text-xs text-muted">{storageError ? "Browser storage unavailable. Download before switching cards." : "Edits save in this browser for each format and event. Your wedding plan stays unchanged."}</p>
        <div className="flex flex-wrap gap-2">
          <a className="btn-primary lg:hidden" href="#preview">Preview card</a>
          <button className="btn-ghost" onClick={() => { if (confirm("Discard edits to this card?")) update(defaults); }}><Icon name="reset" /> Reset card</button>
        </div>
      </section>
      <section id="preview" aria-label="Card preview" className="min-w-0 scroll-mt-20 space-y-4 lg:sticky lg:top-20">
        <div className="rounded-lg border border-line bg-rule p-4">
          <canvas ref={canvas} width={1080} height={1440} role="img" aria-label={text || "Blank card"}
            className="mx-auto block h-auto w-full max-w-[min(400px,45vh)] shadow-lg" />
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <button className="btn-primary" disabled={!text} onClick={download}><Icon name="download" /> Download PNG</button>
          <button className="btn-secondary" disabled={!text} onClick={copy}><Icon name="copy" /> Copy wording</button>
        </div>
        <p role="status" className="text-center text-sm text-muted">{status || "1080 × 1440 px"}</p>
        {status.startsWith("Clipboard") && <textarea aria-label="Card wording" className="input" readOnly value={text} />}
      </section>
    </div>
  );
}
