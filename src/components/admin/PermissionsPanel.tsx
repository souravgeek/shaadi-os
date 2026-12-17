"use client";

import { useState } from "react";
import { ALL, CAP_LABELS, ROLE_LABEL, changeGrant, defaultGrants, managedRoles, protectedReason, visibleSections,
  type ManagedRole, type Policy } from "@/domain/permissions";
import { api } from "@/lib/api";
import { cx } from "@/lib/format";
import { Icon } from "../Icon";

const groups = {
  "Planning": ["settings", "events", "tasks"],
  "Guests and invitations": ["guests", "cards"],
  "Vendor decisions": ["vendors"],
  "Money": ["budget", "payments"],
  "Hospitality and logistics": ["menu", "stay", "dayof", "documents"],
};

export function PermissionsPanel({ initial, demo, trial = false }: { initial: Policy; demo: boolean; trial?: boolean }) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial.grants);
  const [role, setRole] = useState<ManagedRole>("primary_contact");
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const caps = draft[role];
  const changes = managedRoles.flatMap(r => ALL.filter(c => draft[r].includes(c) !== saved.grants[r].includes(c))
    .map(c => ({ role: r, cap: c, added: draft[r].includes(c) })));
  const matches = ALL.filter(c => (CAP_LABELS[c] + " " + c).toLowerCase().includes(search.trim().toLowerCase()));
  async function save() {
    if (demo || !changes.length || busy || !confirm(trial ? "Apply changes to the shared sample weddings?" : "Apply these changes to every wedding? Members will use the new rules on their next request.")) return;
    setBusy(true);
    try {
      const next = await api<Policy>("/api/admin/permissions", "PUT", { revision: saved.revision, grants: draft }, trial ? { "x-sample-policy": "1" } : {});
      setSaved(next);
      setDraft(next.grants);
      setMessage(trial ? "Saved for sample weddings only." : "Permissions saved across all weddings.");
    } catch (e) { setMessage((e as Error).message); }
    finally { setBusy(false); }
  }
  return <section className="space-y-5">
    <header>
      <h2 className="font-serif text-3xl">Workspace permissions</h2>
      <p className="mt-2 max-w-3xl text-sm text-muted">{trial ? "Changes affect only the shared test accounts." : "These rules apply to every wedding."} Couples assign individual roles in Family and settings. Related permissions change together. Review the full list before saving.</p>
    </header>
    {demo && <p className="rounded-xl bg-warn-100 p-4 text-sm">Try the default roles here. Sign in as an administrator to see and save live permissions.</p>}
    <div className="grid items-start gap-5 lg:grid-cols-[260px_1fr]">
      <aside className="space-y-4 lg:sticky lg:top-5">
        <div className="flex flex-wrap gap-2 lg:flex-col" aria-label="Workspace roles">
          {managedRoles.map(r => <button key={r} className={cx("flex items-center justify-between gap-3 rounded-xl border p-3 text-sm font-medium", r === role ? "border-maroon-700 bg-maroon-700 text-paper" : "border-line bg-paper")} aria-pressed={r === role}
            onClick={() => { setRole(r); setSearch(""); }}>
            {ROLE_LABEL[r]} <span className="text-xs">{draft[r].length}/{ALL.length}</span>
          </button>)}
        </div>
        <details className="rounded-xl border border-line p-4 text-sm">
          <summary className="cursor-pointer font-medium">Protected roles</summary>
          <p className="mt-3">Couples keep full control of their weddings. Support can only read workspaces. Vendors can manage their own applications and have no workspace access.</p>
        </details>
        <p className="text-xs leading-relaxed text-muted">Visible sections for {ROLE_LABEL[role].toLowerCase()}<br />{visibleSections(role, caps).map(x => x === "dayof" ? "day of" : x).join(" · ")}</p>
      </aside>
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <input type="search" className="input max-w-xs" aria-label="Search permissions" placeholder="Search permissions" value={search} onChange={e => setSearch(e.target.value)} />
          <button className="btn-ghost text-sm" onClick={() => { setDraft({ ...draft, [role]: defaultGrants()[role] }); setMessage(""); }}><Icon name="reset" />Reset role to defaults</button>
        </div>
        {!matches.length && <p>No matching permissions.</p>}
        {Object.entries(groups).map(([label, prefixes]) => {
          const items = matches.filter(c => prefixes.includes(c.split(".")[0]));
          return items.length > 0 && <section key={label} className="overflow-hidden rounded-xl border border-line bg-paper">
            <h3 className="border-b border-rule bg-ivory px-4 py-2.5 font-serif text-lg">{label}</h3>
            <div className="divide-y divide-rule">{items.map(c => {
              const locked = protectedReason(role, c);
              const checked = caps.includes(c);
              return <label key={c} className={cx("flex min-h-12 items-center justify-between gap-4 px-4 py-3 text-sm", locked ? "text-muted" : "cursor-pointer hover:bg-ivory", checked !== saved.grants[role].includes(c) && "bg-marigold-100/60")}>
                <span>{CAP_LABELS[c]}{locked && <small className="block">{locked}</small>}</span>
                {locked ? <Icon name="lock" className="shrink-0" /> :
                  <input type="checkbox" role="switch" checked={checked} onChange={() => { setDraft({ ...draft, [role]: changeGrant(caps, c, !checked) }); setMessage(""); }}
                    className="h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-muted p-1 transition-colors before:block before:size-4 before:rounded-full before:bg-white before:transition-transform checked:bg-henna-600 checked:before:translate-x-5" />}
              </label>;
            })}</div>
          </section>;
        })}
      </fieldset>
    </div>
    <div className={cx("z-10 rounded-xl border border-line bg-paper p-4 shadow-lg", changes.length > 0 && "sticky bottom-2")}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto text-sm">
          {changes.length ? <details><summary className="cursor-pointer font-semibold">Review {changes.length} {changes.length === 1 ? "change" : "changes"}</summary>
            <ul className="max-h-40 overflow-y-auto pt-2">{changes.map(({ role: r, cap, added }) => <li key={r+cap}>{ROLE_LABEL[r]} · {added ? "Grant" : "Remove"} · {CAP_LABELS[cap]}</li>)}</ul>
          </details> : <span>{demo ? "Demo preview" : "Live policy · Revision " + saved.revision}</span>}
          <p role="status">{message}</p>
        </div>
        <button className="btn-secondary" disabled={busy || !changes.length} onClick={() => { setDraft(saved.grants); setMessage(""); }}>Discard</button>
        <button className="btn-primary" disabled={demo || busy || !changes.length} onClick={save}>{busy ? "Saving…" : "Save permissions"}</button>
      </div>
    </div>
  </section>;
}
