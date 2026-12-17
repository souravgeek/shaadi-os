"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "./Icon";

type Sample = {
  id: string;
  couple: string;
  location: string;
  days?: number;
  events: { name: string; color: string; when: string; details: string }[];
};

export function WeddingPreview({ samples }: { samples: Sample[] }) {
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState<number | null>(null);
  const sample = samples[index] ?? samples[0];
  return (
    <section aria-label="Sample weddings" className="wedding-preview overflow-hidden rounded-[22px] border border-line bg-paper">
      <div className="relative isolate overflow-hidden bg-maroon-700 px-5 py-5 text-ivory sm:px-7">
        <svg className="rosette absolute -right-16 -top-24 -z-10 size-72 text-marigold-400/40" viewBox="-100 -100 200 200" fill="none" stroke="currentColor" strokeWidth=".65" aria-hidden>
          <defs>
            <g id="petal">
              <path d="M0 0 Q-19 -36 0 -57 Q19 -36 0 0 M0 -57 Q-13 -70 0 -90 Q13 -70 0 -57 M0 -63 L0 -82" />
              <circle cy="-94" r="1.5" />
            </g>
          </defs>
          {Array.from({ length: 20 }, (_, i) => <use key={i} href="#petal" transform={`rotate(${18*i})`} />)}
          <circle r="60" /><circle r="97" />
        </svg>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-[.16em] text-marigold-100">Sample wedding</span>
          {samples.length > 1 && <button className="preview-switch flex items-center gap-2 rounded-full border border-ivory/40 bg-maroon-700 px-3 py-1.5 text-xs hover:bg-maroon-600"
            onClick={() => { setExpanded(null); setIndex((index + 1) % samples.length); }}>
            Switch couple <Icon name="reset" size={14} />
          </button>}
        </div>
        <div key={sample.id} aria-live="polite" className="motion-enter mt-4 flex items-end justify-between gap-2">
          <div>
            <h2 className="font-serif text-2xl sm:text-3xl">{sample.couple}</h2>
            <p className="mt-1 text-sm text-maroon-100">{sample.location}</p>
          </div>
          {sample.days !== undefined && <div className="shrink-0 text-right text-xs"><strong className="block font-serif text-3xl font-normal tnum">{Math.abs(sample.days)}</strong>{sample.days < 0 ? "days ago" : "days to go"}</div>}
        </div>
      </div>
      <ol key={sample.id} className="preview-list px-3 py-3 sm:px-5">
        {sample.events.map((event, i) => (
          <li key={i} style={{ animationDelay: `${Math.min(i, 6) * 45}ms` }}>
            <button className="flex w-full items-center gap-3 rounded-lg px-2 py-3 text-left text-sm hover:bg-ivory" aria-expanded={expanded === i}
              onClick={() => setExpanded(expanded === i ? null : i)}>
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: event.color }} />
              <span className="flex-1 font-semibold">{event.name}</span>
              <span className="text-xs text-muted sm:text-sm">{event.when}</span>
              <Icon name="chevron" size={14} />
            </button>
            <div className="event-detail" aria-hidden={expanded !== i}>
              <div className="overflow-hidden"><p className="pb-3 pl-8 pr-3 text-sm text-muted">{event.details}</p></div>
            </div>
          </li>
        ))}
      </ol>
      <Link href={`/w/${sample.id}`} className="flex items-center justify-between border-t border-rule px-5 py-4 text-sm font-semibold text-maroon-700 hover:bg-maroon-50 sm:px-7">Open their plan <Icon name="arrow" /></Link>
    </section>
  );
}
