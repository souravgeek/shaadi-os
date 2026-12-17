"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { Section } from "@/domain/permissions";
import { cx } from "@/lib/format";
import { Icon, type IconName } from "../Icon";

const ITEMS: { key: Section | "settings"; path: string; icon: IconName; group: "plan" | "people" | "run" }[] = [
  { key: "home", path: "", icon: "home", group: "plan" },
  { key: "events", path: "/events", icon: "calendar", group: "plan" },
  { key: "vendors", path: "/vendors", icon: "store", group: "plan" },
  { key: "budget", path: "/budget", icon: "rupee", group: "plan" },
  { key: "checklist", path: "/checklist", icon: "tasks", group: "plan" },
  { key: "guests", path: "/guests", icon: "users", group: "people" },
  { key: "communications", path: "/communications", icon: "message", group: "people" },
  { key: "cards", path: "/cards", icon: "mail", group: "people" },
  { key: "stay", path: "/stay", icon: "bed", group: "people" },
  { key: "menu", path: "/menu", icon: "food", group: "people" },
  { key: "documents", path: "/documents", icon: "file", group: "run" },
  { key: "dayof", path: "/day-of", icon: "dayof", group: "run" },
  { key: "settings", path: "/settings", icon: "settings", group: "run" },
];
const MOBILE: (Section | "more")[] = ["home", "events", "guests", "budget", "more"];

export function WorkspaceShell({ id, sections, labels, canSettings, children, top, tools }: { tools: React.ReactNode; id: string; sections: Section[]; labels: Record<string, string>; canSettings: boolean; children: React.ReactNode; top: React.ReactNode }) {
  const path = usePathname();
  const base = `/w/${id}`;
  const [more, setMore] = useState(false);
  const items = ITEMS.filter((i) => (i.key === "settings" ? canSettings : sections.includes(i.key)));
  const active = (p: string) => (p === "" ? path === base : path?.startsWith(base + p));
  const groups: ["plan" | "people" | "run", string][] = [["plan", labels["nav.group.plan"]], ["people", labels["nav.group.people"]], ["run", labels["nav.group.run"]]];
  return (
    <div className="workspace min-h-screen">
      {top}
      <div className="mx-auto flex max-w-[1320px] gap-8 px-4 pb-28 pt-5 md:pb-12">
        <aside className="sticky top-16 hidden max-h-[calc(100dvh-9rem)] overflow-y-auto w-48 shrink-0 md:block" aria-label="Workspace">
          {groups.map(([g, label]) => {
            const list = items.filter((i) => i.group === g);
            if (!list.length) return null;
            return (
              <div key={g} className="mb-4">
                <div className="mb-1 px-2 text-xs text-muted">{label}</div>
                {list.map((i) => (
                  <Link key={i.key} href={base + i.path} aria-current={active(i.path) ? "page" : undefined} className={cx("flex min-h-9 items-center gap-2.5 rounded-[6px] px-2 py-1.5 text-sm", active(i.path) ? "bg-ink text-ivory" : "text-ink hover:bg-rule")}>
                    <Icon name={i.icon} />
                    {labels[`nav.${i.key}`]}
                  </Link>
                ))}
              </div>
            );
          })}
        </aside>
        <main className="min-w-0 flex-1">
          <div className={path === base + "/communications" ? "hub-tools" : "contents"}>{tools}</div>
          {children}
        </main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-paper/95 backdrop-blur md:hidden" aria-label="Workspace">
        {MOBILE.filter((k) => k === "more" || sections.includes(k as Section)).map((k) => {
          if (k === "more")
            return (
              <button key="more" aria-expanded={more} onClick={() => setMore(true)} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] text-muted">
                <Icon name="menu" size={20} />
                {labels["nav.more"]}
              </button>
            );
          const i = ITEMS.find((x) => x.key === k)!;
          return (
            <Link key={k} aria-current={active(i.path) ? "page" : undefined} href={base + i.path} className={cx("flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px]", active(i.path) ? "text-maroon-700" : "text-muted")}>
              <Icon name={i.icon} size={20} />
              {labels[`nav.${k}`]}
            </Link>
          );
        })}
      </nav>
      {more && (
        <div role="dialog" aria-label={labels["nav.more"]} aria-modal="true" onKeyDown={e => { if (e.key === "Escape") setMore(false); }} className="fixed inset-0 z-50 bg-ink/30 md:hidden" onClick={() => setMore(false)}>
          <div className="absolute inset-x-0 bottom-0 max-h-[90dvh] overflow-y-auto rounded-t-2xl bg-paper p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between">
              <strong>{labels["nav.more"]}</strong>
              <button autoFocus className="btn-ghost" aria-label="Close" onClick={() => setMore(false)}><Icon name="x" /></button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {items.map((i) => (
                <Link key={i.key} href={base + i.path} onClick={() => setMore(false)} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg border border-line px-1 text-center text-xs">
                  <Icon name={i.icon} size={20} />
                  {labels[`nav.${i.key}`]}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
