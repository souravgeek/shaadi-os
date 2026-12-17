"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MenuItem } from "@/domain/menu";
import type { Menu, WeddingEvent } from "@/domain/types";
import { api } from "@/lib/api";
import { eventColor } from "@/lib/eventColor";
import { cx, fmtDay, inr } from "@/lib/format";
import { Icon } from "../Icon";

type MenuRow = {
  menu: Menu;
  event: WeddingEvent;
  plates: { confirmedHeads: number; expectedFromPending: number; kids: number; elderly: number; guestPlates: number; staffMeals: number; byDiet: Record<string, number> };
  cost: { foodPerPlate: number; platesWithWastage: number; food: number; service: number; crockery: number; bar: number; staff: number; gst: number; total: number; perPlate: number };
  warnings: string[];
  barAllowed: boolean;
};

const DIET: Record<string, string> = { veg: "Veg", non_veg: "Non-veg", jain: "Jain", vegan: "Vegan", halal: "Halal" };

export function MenuPlanner({ weddingId, menus, unplanned, items, templates, courses, bar, priceIndex, canEdit, canFreeze, canComment, showMoney }: { weddingId: string; menus: MenuRow[]; unplanned: { id: string; name: string }[]; items: MenuItem[]; templates: { id: string; label: string }[]; courses: [string, string][]; bar: { id: string; label: string; perHead: number }[]; priceIndex: number; canEdit: boolean; canFreeze: boolean; canComment: boolean; showMoney: boolean }) {
  const router = useRouter();
  const [active, setActive] = useState(menus[0]?.menu.id ?? "");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState("");
  const [comment, setComment] = useState("");
  const m = menus.find((x) => x.menu.id === active) ?? menus[0];
  const call = async (fn: () => Promise<unknown>, ok = "") => {
    setBusy(true);
    setMsg("");
    try {
      await fn();
      if (ok) setMsg(ok);
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  };
  const patch = (body: Partial<Menu>) => call(() => api(`/api/weddings/${weddingId}/menus/${m.menu.id}`, "PATCH", body));
  const editable = canEdit && !m?.menu.frozen;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2" role="tablist">
        {menus.map((x) => (
          <button key={x.menu.id} role="tab" aria-selected={x.menu.id === m?.menu.id} onClick={() => setActive(x.menu.id)} className={cx("flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm", x.menu.id === m?.menu.id ? "border-ink bg-ink text-ivory" : "border-line bg-paper")}>
            <span className="h-2 w-2 rounded-full" style={{ background: eventColor(x.event.templateKey) }} />
            {x.event.name}
            {x.menu.frozen && <Icon name="lock" size={12} />}
          </button>
        ))}
        {canEdit && unplanned.map((e) => (
          <button key={e.id} className="btn-ghost min-h-10" disabled={busy} onClick={() => call(() => api(`/api/weddings/${weddingId}/menus`, "POST", { eventId: e.id }), `Menu started for ${e.name}`)}><Icon name="plus" size={14} />{e.name}</button>
        ))}
      </div>
      {m && (
        <div key={m.menu.id} className="motion-enter grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl">{m.event.name}</h2>
                <p className="text-sm text-muted">{fmtDay(m.event.date)}{m.event.startTime ? `, ${m.event.startTime}` : ""}{m.menu.frozen ? ` · Frozen (version ${m.menu.frozen.version}) by ${m.menu.frozen.by}` : ""}</p>
              </div>
              {editable && (
                <label className="text-sm">
                  <span className="label">Start from a template</span>
                  <select className="input" value="" onChange={(e) => e.target.value && confirm("Replace the dishes with this template?") && patch({ templateId: e.target.value })}>
                    <option value="">Choose…</option>
                    {templates.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </select>
                </label>
              )}
            </div>
            {m.warnings.length > 0 && <ul className="space-y-1 text-sm text-warn-600">{m.warnings.map((w, i) => <li key={i}><Icon name="alert" size={13} className="mr-1 inline" />{w}</li>)}</ul>}
            {courses.map(([cid, clabel]) => {
              const inMenu = m.menu.itemIds.map((id) => items.find((i) => i.id === id)).filter((i): i is MenuItem => !!i && i.course === cid);
              const available = items.filter((i) => i.course === cid && !m.menu.itemIds.includes(i.id));
              if (!inMenu.length && !editable) return null;
              return (
                <section key={cid} className="border-t border-rule pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{clabel}</h3>
                    {editable && available.length > 0 && (
                      <select aria-label={`Add to ${clabel}`} className="min-h-9 max-w-full rounded-[6px] border border-line bg-paper px-2 text-xs" value={adding === cid ? "" : ""} onChange={(e) => { if (e.target.value) { setAdding(cid); patch({ itemIds: [...m.menu.itemIds, e.target.value] }); } }}>
                        <option value="">Add a dish…</option>
                        {available.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.diet.map((d) => DIET[d]).join(", ")}){showMoney ? ` · ${inr(Math.round(i.costPerHead * priceIndex))}` : ""}</option>)}
                      </select>
                    )}
                  </div>
                  <ul className="mt-1 divide-y divide-rule">
                    {inMenu.map((i) => (
                      <li key={i.id} className="flex items-center gap-3 py-1.5 text-sm">
                        <span className="min-w-0 flex-1">{i.name}<span className="ml-2 text-xs text-muted">{i.diet.map((d) => DIET[d]).join(" · ")}{i.allergens.length ? ` · contains ${i.allergens.join(", ")}` : ""}</span></span>
                        {showMoney && <span className="tnum text-xs text-muted">{inr(Math.round(i.costPerHead * priceIndex))}</span>}
                        {editable && <button aria-label={`Remove ${i.name}`} className="btn-ghost min-h-8 px-1.5" onClick={() => patch({ itemIds: m.menu.itemIds.filter((x) => x !== i.id) })}><Icon name="x" size={14} /></button>}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
            {m.barAllowed ? (
              <section className="border-t border-rule pt-3">
                <h3 className="text-sm font-semibold">Beverages and bar</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {bar.map((b) => (
                    <button key={b.id} disabled={!editable} onClick={() => patch({ bar: b.id as Menu["bar"] })} className={cx("min-h-9 rounded-full border px-3 text-sm", m.menu.bar === b.id ? "border-ink bg-ink text-ivory" : "border-line")}>{b.label}{b.perHead && showMoney ? ` · ${inr(Math.round(b.perHead * priceIndex))}/head` : ""}</button>
                  ))}
                </div>
              </section>
            ) : (
              <p className="border-t border-rule pt-3 text-sm text-muted">This event is alcohol-free, so bar options are hidden.</p>
            )}
            <section className="border-t border-rule pt-3">
              <h3 className="text-sm font-semibold">Family comments</h3>
              <ul className="mt-2 space-y-2 text-sm">{m.menu.comments.map((c, i) => <li key={i}><span className="text-muted">{c.by}:</span> {c.text}</li>)}{!m.menu.comments.length && <li className="text-muted">No comments yet. Each side can comment on dishes here.</li>}</ul>
              {canComment && (
                <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); call(() => api(`/api/weddings/${weddingId}/menus/${m.menu.id}`, "POST", { action: "comment", text: comment }).then(() => setComment(""))); }}>
                  <input className="input" placeholder="e.g. Add a Jain dal for Nani" value={comment} onChange={(e) => setComment(e.target.value)} />
                  <button className="btn-secondary" disabled={!comment.trim()}>Post</button>
                </form>
              )}
            </section>
            {m.menu.versions.length > 0 && (
              <section className="border-t border-rule pt-3">
                <h3 className="text-sm font-semibold">Version history</h3>
                <ul className="mt-1 text-sm text-muted">{m.menu.versions.map((v) => <li key={v.version}>Version {v.version}: {v.itemIds.length} dishes, {v.plates} plates{showMoney ? `, ${inr(v.perPlate)} a plate, ${inr(v.total)} total` : ""} · {v.by}, {new Date(v.at).toLocaleDateString("en-IN")}</li>)}</ul>
              </section>
            )}
          </div>

          <aside className="h-fit space-y-4 lg:sticky lg:top-28">
            <div className="rounded-[10px] border border-line bg-paper p-4">
              <div className="eyebrow">Plates for this event</div>
              <div className="font-serif text-4xl tnum">{m.plates.guestPlates}</div>
              <p className="text-xs text-muted">{m.plates.confirmedHeads} confirmed + about {m.plates.expectedFromPending} of the pending replies ({m.menu.unconfirmedPct}%), children at half a plate. Plus {m.menu.staffMeals} staff and vendor meals.</p>
              <ul className="mt-3 grid grid-cols-2 gap-1 text-xs">
                {Object.entries(m.plates.byDiet).map(([k, v]) => <li key={k} className="flex justify-between border-b border-rule py-1"><span>{DIET[k] ?? k}</span><span className="tnum">{v}</span></li>)}
                <li className="flex justify-between border-b border-rule py-1"><span>Children</span><span className="tnum">{m.plates.kids}</span></li>
                <li className="flex justify-between border-b border-rule py-1"><span>Elders (soft food)</span><span className="tnum">{m.plates.elderly}</span></li>
              </ul>
            </div>
            {showMoney && <div className="rounded-[10px] border border-line bg-paper p-4 text-sm">
              <div className="flex justify-between"><span>Food per plate</span><span className="tnum">{inr(m.cost.foodPerPlate)}</span></div>
              <div className="flex justify-between text-muted"><span>Plates incl. {m.menu.wastagePct}% wastage buffer</span><span className="tnum">{m.cost.platesWithWastage}</span></div>
              <div className="flex justify-between text-muted"><span>Service staff</span><span className="tnum">{inr(m.cost.service)}</span></div>
              <div className="flex justify-between text-muted"><span>Crockery</span><span className="tnum">{inr(m.cost.crockery)}</span></div>
              {m.cost.bar > 0 && <div className="flex justify-between text-muted"><span>Bar</span><span className="tnum">{inr(m.cost.bar)}</span></div>}
              <div className="flex justify-between text-muted"><span>Staff meals</span><span className="tnum">{inr(m.cost.staff)}</span></div>
              <div className="flex justify-between text-muted"><span>GST</span><span className="tnum">{inr(m.cost.gst)}</span></div>
              <div className="mt-2 flex justify-between border-t border-rule pt-2 font-semibold"><span>Total</span><span className="tnum">{inr(m.cost.total)}</span></div>
              <div className="flex justify-between text-muted"><span>All-in per plate</span><span className="tnum">{inr(m.cost.perPlate)}</span></div>
              {editable && (
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <label className="text-xs">Wastage %<input type="number" min={0} max={25} className="input mt-1" defaultValue={m.menu.wastagePct} onBlur={(e) => patch({ wastagePct: Number(e.target.value) })} /></label>
                  <label className="text-xs">Pending who come %<input type="number" min={0} max={100} className="input mt-1" defaultValue={m.menu.unconfirmedPct} onBlur={(e) => patch({ unconfirmedPct: Number(e.target.value) })} /></label>
                  <label className="text-xs">Staff meals<input type="number" min={0} className="input mt-1" defaultValue={m.menu.staffMeals} onBlur={(e) => patch({ staffMeals: Number(e.target.value) })} /></label>
                </div>
              )}
            </div>}
            {canFreeze && (
              <button className={m.menu.frozen ? "btn-secondary w-full" : "btn-primary w-full"} disabled={busy} onClick={() => call(() => api(`/api/weddings/${weddingId}/menus/${m.menu.id}`, "POST", { action: m.menu.frozen ? "unfreeze" : "freeze" }), m.menu.frozen ? "Menu unlocked" : "Menu frozen; the version is saved")}>
                <Icon name="lock" size={14} />{m.menu.frozen ? "Unfreeze to edit" : "Freeze this menu"}
              </button>
            )}
            {m.menu.frozen && <button className="btn-ghost w-full" onClick={() => window.print()}><Icon name="download" size={14} />Print or save as PDF</button>}
            {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
          </aside>
        </div>
      )}
    </div>
  );
}
