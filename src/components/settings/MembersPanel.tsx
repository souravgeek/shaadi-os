"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Contact, MemberRole, RoutingRule } from "@/domain/types";
import { api } from "@/lib/api";
import { Icon } from "../Icon";

type M = Omit<Contact, "inviteKeyHash"> & { role: MemberRole; roleLabel: string; invited: boolean };

export function MembersPanel({ roleHelp, weddingId, isDemo, members, routing }: { roleHelp: Record<MemberRole, string[]>; weddingId: string; isDemo: boolean; members: M[]; routing: (RoutingRule & { weddingId: string })[] }) {
  const router = useRouter();
  const [list, setList] = useState(members);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api(`/api/weddings/${weddingId}/contacts`, "PUT", { contacts: list, routing: routing.map(({ categoryId, contactId }) => ({ categoryId, contactId })) });
      setMsg("Saved");
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  };
  return (
    <div className="space-y-8">
      <section>
        <h2 className="font-serif text-xl">People in this plan</h2>
        <ul className="mt-3 divide-y divide-rule border-y border-rule">
          {list.map((m, i) => (
            <li key={m.id} className="grid gap-3 py-3 sm:grid-cols-[1fr_200px_110px_auto] sm:items-center">
              <div>
                <div className="font-medium">{m.name} <span className="text-sm text-muted">{m.relation}</span></div>
                <div className="text-xs text-muted">{roleHelp[m.role].length} permissions{m.joinedAt ? " · joined" : m.invited ? " · invite link created" : ""}</div>
                <details className="mt-1 text-xs text-muted">
                  <summary className="cursor-pointer">View access</summary>
                  <ul className="mt-2 space-y-1">{roleHelp[m.role].map(item => <li key={item}>{item}</li>)}</ul>
                </details>
              </div>
              <select aria-label={`Role for ${m.name}`} className="input" disabled={m.isOwner || m.isPrimary} value={m.role} onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, role: e.target.value as MemberRole } : x)))}>
                {m.isOwner && <option value="owner">Couple</option>}
                {m.isPrimary && <option value="primary_contact">Primary contact</option>}
                <option value="family">Family collaborator</option>
                <option value="coordinator">Coordinator</option>
              </select>
              <label className="text-xs text-muted">Guest quota<input type="number" min={0} className="input mt-0.5" value={m.quota ?? ""} disabled={m.role !== "family"} onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, quota: e.target.value ? Number(e.target.value) : undefined } : x)))} /></label>
              <div className="flex flex-col items-start gap-1">
                {m.role !== "owner" && (
                  <button className="btn-ghost min-h-9 text-sm" disabled={busy} onClick={async () => {
                    try {
                      const r = await api<{ link: string }>(`/api/weddings/${weddingId}/members/${m.id}/invite`, "POST");
                      setLinks({ ...links, [m.id]: r.link });
                    } catch (e) {
                      setMsg((e as Error).message);
                    }
                  }}><Icon name="send" size={14} />{m.invited ? "New invite link" : "Create invite link"}</button>
                )}
                {links[m.id] && (
                  <span className="flex gap-1">
                    <button className="btn-secondary min-h-8 py-1 text-xs" onClick={() => { navigator.clipboard?.writeText(links[m.id]); setMsg(`Link for ${m.name} copied`); }}><Icon name="copy" size={12} />Copy</button>
                    <a className="btn-secondary min-h-8 py-1 text-xs" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Join our wedding plan on Taiyaari: ${links[m.id]}`)}`}><Icon name="share" size={12} />WhatsApp</a>
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center gap-3">
          <button className="btn-primary" disabled={busy} onClick={save}>Save roles and quotas</button>
          <span className="text-xs text-muted">Add or remove people in <a className="underline" href={`/onboarding/${weddingId}?step=6`}>setup, step 6</a>. An invite link is personal: whoever opens it acts as that person, so send it only to them. Creating a new link turns off the old one.</span>
        </div>
        {msg && <p role="status" className="mt-2 text-sm text-muted">{msg}</p>}
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="font-serif text-xl">Export my data</h2>
          <p className="mt-1 text-sm text-muted">Everything in this plan as a JSON file: events, people, guests and RSVPs, tasks, payments, menus and rooms.</p>
          <a className="btn-secondary mt-3" href={`/api/weddings/${weddingId}/export`}><Icon name="download" size={14} />Download</a>
        </div>
        <div>
          <h2 className="font-serif text-xl">Delete this wedding</h2>
          <p className="mt-1 text-sm text-muted">Removes the wedding, every guest and phone number, RSVPs, payments logged, menus, rooms and tasks. It can't be undone. Anonymous usage counts stay, with the link to this wedding removed.</p>
          <button className="btn-secondary mt-3 text-risk-600" disabled={isDemo} title={isDemo ? "Sample weddings can't be deleted" : undefined} onClick={async () => {
            if (prompt('Type "delete" to permanently delete this wedding') !== "delete") return;
            await api(`/api/weddings/${weddingId}`, "DELETE");
            window.location.href = "/";
          }}><Icon name="trash" size={14} />Delete permanently</button>
        </div>
      </section>
    </div>
  );
}
