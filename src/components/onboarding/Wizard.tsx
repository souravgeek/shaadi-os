"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { City } from "@/domain/config";
import type { DateInsight } from "@/domain/dates";
import type { ResolvedEvent } from "@/domain/templates";
import type { BudgetBucket, Contact, RoutingRule, TaxonomyTradition, VendorCategory, Wedding, WeddingEvent } from "@/domain/types";
import { api } from "@/lib/api";
import { cx, fmtDate, inr, inrShort } from "@/lib/format";
import { EventEditor, type EditableEvent } from "@/components/EventEditor";

type Config = { traditions: TaxonomyTradition[]; vendorCategories: VendorCategory[]; budgetBuckets: BudgetBucket[]; cities: City[]; marketplace: { defaultApprovalLimit: number } };
type Bundle = { wedding: Wedding; events: WeddingEvent[]; contacts: Contact[]; routing: (RoutingRule & { weddingId: string })[] };

const STEPS = ["Tradition", "Where you live", "Wedding location", "Budget", "Events and guests", "Contacts", "Dates", "Style", "Review"];

export function Wizard({ config, bundle, initialStep }: { config: Config; bundle?: Bundle; templateEvents?: ResolvedEvent[]; initialStep: number }) {
  const router = useRouter();
  const [step, setStep] = useState(Math.min(Math.max(initialStep, 1), 9));
  const [w, setW] = useState<Partial<Wedding>>(bundle?.wedding ?? { traditionIds: [], communityIds: [], coupleNames: { bride: "", groom: "" } });
  const [events, setEvents] = useState<EditableEvent[]>(bundle?.events ?? []);
  const [contacts, setContacts] = useState<Partial<Contact>[]>(bundle?.contacts.length ? bundle.contacts : defaultContacts(bundle?.wedding));
  const [routing, setRouting] = useState<RoutingRule[]>(bundle?.routing ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = bundle?.wedding.id;

  useEffect(() => {
    if (bundle) setEvents(bundle.events);
  }, [bundle]);

  const set = (patch: Partial<Wedding>) => setW((x) => ({ ...x, ...patch }));

  async function save(next: number) {
    setSaving(true);
    setError(null);
    try {
      if (step === 1) {
        if (!w.traditionIds?.length) throw new Error("Pick at least one tradition");
        if (!id) {
          const created = await api<Wedding>("/api/weddings", "POST", { bride: w.coupleNames?.bride, groom: w.coupleNames?.groom, traditionIds: w.traditionIds, communityIds: w.communityIds, customTradition: w.customTradition });
          router.replace(`/onboarding/${created.id}?step=2`);
          router.refresh();
          return;
        }
        await api(`/api/weddings/${id}`, "PATCH", { coupleNames: w.coupleNames, traditionIds: w.traditionIds, communityIds: w.communityIds, customTradition: w.customTradition, onboardingStep: next });
        router.refresh(); // events may have been rebuilt
      } else if (step === 2) {
        await api(`/api/weddings/${id}`, "PATCH", { brideCity: w.brideCity, groomCity: w.groomCity, onboardingStep: next });
      } else if (step === 3) {
        await api(`/api/weddings/${id}`, "PATCH", { weddingCity: w.weddingCity, isDestination: !!config.cities.find((c) => c.id === w.weddingCity)?.destination, onboardingStep: next });
        setEvents((ev) => ev.map((e) => ({ ...e, city: e.city || w.weddingCity })));
      } else if (step === 4) {
        const total = Object.values(w.budgetSplit ?? {}).reduce((a, b) => a + b, 0);
        if (total !== 100) throw new Error(`Budget split adds up to ${total}%. Make it 100% to continue.`);
        await api(`/api/weddings/${id}`, "PATCH", { totalBudget: w.totalBudget, flexibilityPct: w.flexibilityPct, budgetSplit: w.budgetSplit, fundedBy: w.fundedBy, approvalLimit: w.approvalLimit, onboardingStep: next });
      } else if (step === 5) {
        const saved = await api<WeddingEvent[]>(`/api/weddings/${id}/events`, "PUT", { events: events.map((e) => ({ ...e, id: e.id.startsWith("new_") ? undefined : e.id })) });
        setEvents(saved);
        await api(`/api/weddings/${id}`, "PATCH", { onboardingStep: next });
      } else if (step === 6) {
        const primary = contacts.find((c) => c.isPrimary);
        if (!primary?.name || !primary?.phone) throw new Error("The primary contact needs a name and phone number");
        const saved = await api<Contact[]>(`/api/weddings/${id}/contacts`, "PUT", { contacts, routing: routing.filter((r) => r.contactId) });
        // map temp ids → saved ids for routing
        setContacts(saved);
        await api(`/api/weddings/${id}`, "PATCH", { onboardingStep: next });
      } else if (step === 7) {
        await api(`/api/weddings/${id}`, "PATCH", { mainDate: w.mainDate || undefined, datesDecided: !!w.mainDate, reanchor: !!w.mainDate, onboardingStep: next });
        router.refresh();
      } else if (step === 8) {
        await api(`/api/weddings/${id}`, "PATCH", { preferences: w.preferences, onboardingStep: next });
      } else if (step === 9) {
        await api(`/api/weddings/${id}/finish-onboarding`, "POST");
        router.push(`/w/${id}`);
        router.refresh();
        return;
      }
      setStep(next);
      router.replace(`/onboarding/${id}?step=${next}`, { scroll: true });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 pb-32 pt-6">
      <div className="mb-6">
        <div className="flex items-center justify-between text-xs text-muted">
          <span>
            Step {step} of 9 · {STEPS[step - 1]}
          </span>
          <span>Autosaves when you continue</span>
        </div>
        <div className="mt-2 flex gap-1" aria-hidden>
          {STEPS.map((s, i) => (
            <button
              key={s}
              disabled={!id || i + 1 > (bundle?.wedding.onboardingStep ?? 1)}
              onClick={() => setStep(i + 1)}
              className={cx("h-1.5 flex-1 rounded-full", i + 1 <= step ? "bg-maroon-600" : "bg-line")}
              title={s}
            />
          ))}
        </div>
      </div>

      {step === 1 && <StepTradition config={config} w={w} set={set} />}
      {step === 2 && <StepHome config={config} w={w} set={set} />}
      {step === 3 && <StepLocation config={config} w={w} set={set} events={events} />}
      {step === 4 && <StepBudget config={config} w={w} set={set} />}
      {step === 5 && (
        <Step title="Your events, locations and guests" sub="Built from your tradition. Toggle events on or off, and change the city, guests or date for each one.">
          <EventEditor events={events} onChange={setEvents} cities={config.cities} />
        </Step>
      )}
      {step === 6 && <StepContacts contacts={contacts} setContacts={setContacts} routing={routing} setRouting={setRouting} categories={config.vendorCategories} />}
      {step === 7 && id && <StepDates w={w} set={set} weddingId={id} />}
      {step === 8 && <StepStyle w={w} set={set} />}
      {step === 9 && <StepReview w={w} events={events} contacts={contacts} config={config} goTo={setStep} />}

      {error && <p className="mt-4 rounded-lg bg-risk-100 px-3 py-2 text-sm text-risk-600">{error}</p>}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
          {step > 1 && (
            <button className="btn-secondary" onClick={() => setStep(step - 1)} disabled={saving}>
              Back
            </button>
          )}
          {[2, 3, 7, 8].includes(step) && (
            <button className="btn-ghost" onClick={() => save(step + 1)} disabled={saving}>
              Skip for now
            </button>
          )}
          <button className="btn-primary ml-auto px-6" onClick={() => save(Math.min(step + 1, 9))} disabled={saving}>
            {saving ? "Saving…" : step === 9 ? "Open my workspace" : "Continue"}
          </button>
        </div>
      </div>
    </main>
  );
}

function defaultContacts(w?: Wedding): Partial<Contact>[] {
  return [
    { id: "tmp_bride", name: w?.coupleNames.bride ?? "", side: "bride", relation: "self", isOwner: true, phone: "", language: "en", planningRoles: ["decision_maker"] },
    { id: "tmp_groom", name: w?.coupleNames.groom ?? "", side: "groom", relation: "self", isOwner: true, phone: "", language: "en", planningRoles: ["decision_maker"] },
    { id: "tmp_primary", name: "", side: "bride", relation: "parent", isPrimary: true, phone: "", language: "hi", planningRoles: ["logistics"] },
  ];
}

function Step({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section>
      <h1 className="font-serif text-2xl font-semibold sm:text-3xl">{title}</h1>
      {sub && <p className="mt-1 text-muted">{sub}</p>}
      <div className="mt-6 space-y-5">{children}</div>
    </section>
  );
}

function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={cx("rounded-full border px-3 py-1.5 text-sm transition", on ? "border-maroon-600 bg-maroon-600 text-white" : "border-line bg-paper hover:border-maroon-500")}>
      {children}
    </button>
  );
}

type StepProps = { config: Config; w: Partial<Wedding>; set: (p: Partial<Wedding>) => void };

function StepTradition({ config, w, set }: StepProps) {
  const toggle = (arr: string[] = [], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const selected = config.traditions.filter((t) => w.traditionIds?.includes(t.id));
  return (
    <Step title="Tell us about your wedding" sub="Pick everything that applies. For an interfaith or intercultural wedding, choose both traditions and we'll combine the events and flag ritual differences.">
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="label">Bride&apos;s first name</span>
          <input className="input" value={w.coupleNames?.bride ?? ""} onChange={(e) => set({ coupleNames: { bride: e.target.value, groom: w.coupleNames?.groom ?? "" } })} />
        </label>
        <label>
          <span className="label">Groom&apos;s first name</span>
          <input className="input" value={w.coupleNames?.groom ?? ""} onChange={(e) => set({ coupleNames: { groom: e.target.value, bride: w.coupleNames?.bride ?? "" } })} />
        </label>
      </div>
      <div>
        <span className="label">Religion or tradition</span>
        <div className="flex flex-wrap gap-2">
          {config.traditions.map((t) => (
            <Pill key={t.id} on={!!w.traditionIds?.includes(t.id)} onClick={() => set({ traditionIds: toggle(w.traditionIds, t.id), communityIds: (w.communityIds ?? []).filter((c) => !c.startsWith(`${t.id}.`) || !w.traditionIds?.includes(t.id)) })}>
              {t.label}
              {t.templateId !== "generic" && <span className="ml-1 text-[10px] opacity-70">full plan</span>}
            </Pill>
          ))}
        </div>
      </div>
      {selected.map(
        (t) =>
          t.communities.length > 0 && (
            <div key={t.id}>
              <span className="label">{t.label}: community or regional style (optional)</span>
              <div className="flex flex-wrap gap-1.5">
                {t.communities.map((c) => (
                  <Pill key={c.id} on={!!w.communityIds?.includes(c.id)} onClick={() => set({ communityIds: toggle(w.communityIds, c.id) })}>
                    {c.label}
                  </Pill>
                ))}
              </div>
            </div>
          ),
      )}
      {(w.traditionIds?.includes("custom") || selected.some((t) => t.templateId === "generic")) && (
        <div>
          <label className="block">
            <span className="label">Describe your tradition or custom ceremony</span>
            <textarea className="input min-h-20" value={w.customTradition ?? ""} onChange={(e) => set({ customTradition: e.target.value })} placeholder="e.g. Punjabi Hindu bride and Malayali Christian groom: church wedding plus a Sangeet" />
          </label>
          <p className="mt-1 text-xs text-muted">We&apos;ll start you on a general plan. You can add custom events, and the assistant can help with specific rituals.</p>
        </div>
      )}
      {(w.traditionIds?.length ?? 0) > 1 && <p className="rounded-lg bg-marigold-100 px-3 py-2 text-sm text-warn-600">Interfaith plan: we&apos;ll combine both event lists and mark events that only one tradition has, so both families can decide together.</p>}
    </Step>
  );
}

function CitySelect({ cities, value, onChange, label }: { cities: City[]; value?: string; onChange: (v: string) => void; label: string }) {
  const states = [...new Set(cities.map((c) => c.state))].sort();
  return (
    <label className="block">
      <span className="label">{label}</span>
      <select className="input" value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose a city…</option>
        {states.map((s) => (
          <optgroup key={s} label={s}>
            {cities.filter((c) => c.state === s).map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

function StepHome({ config, w, set }: StepProps) {
  return (
    <Step title="Where do you both live?" sub="This helps us plan guest travel and find vendors who serve both cities.">
      <div className="grid gap-4 sm:grid-cols-2">
        <CitySelect cities={config.cities} value={w.brideCity} onChange={(v) => set({ brideCity: v })} label="Bride's city" />
        <CitySelect cities={config.cities} value={w.groomCity} onChange={(v) => set({ groomCity: v })} label="Groom's city" />
      </div>
    </Step>
  );
}

function StepLocation({ config, w, set, events }: StepProps & { events: EditableEvent[] }) {
  const [suggest, setSuggest] = useState(false);
  const destinations = config.cities.filter((c) => c.destination);
  const peak = Math.max(0, ...events.filter((e) => e.enabled).map((e) => e.guestsBride + e.guestsGroom));
  const perHead = (w.totalBudget ?? 2_500_000) / Math.max(peak, 1);
  const ranked = [...destinations].sort((a, b) => Math.abs(a.priceIndex * 9000 - perHead) - Math.abs(b.priceIndex * 9000 - perHead));
  return (
    <Step title="Where do you want to get married?" sub="Events default to this city. You can still move any single event, for example the reception, to another city.">
      <CitySelect cities={config.cities} value={w.weddingCity} onChange={(v) => set({ weddingCity: v })} label="Wedding city" />
      <div>
        <span className="label">Or a destination wedding</span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {destinations.map((c) => (
            <button key={c.id} type="button" onClick={() => set({ weddingCity: c.id })} className={cx("rounded-xl border p-3 text-left transition", w.weddingCity === c.id ? "border-maroon-600 bg-maroon-50" : "border-line bg-paper hover:border-maroon-500")}>
              <div className="font-medium">{c.label}</div>
              <div className="text-xs text-muted">{c.state} · price index {c.priceIndex.toFixed(2)}×</div>
            </button>
          ))}
        </div>
      </div>
      <button type="button" className="btn-ghost" onClick={() => setSuggest(!suggest)}>
        Not sure? Suggest destinations for my budget and guest count
      </button>
      {suggest && (
        <div className="card">
          <p className="text-sm text-muted">
            Based on about {inrShort(perHead)} per guest ({peak} guests, {inrShort(w.totalBudget ?? 2_500_000)} budget):
          </p>
          <ol className="mt-2 space-y-1 text-sm">
            {ranked.slice(0, 3).map((c, i) => (
              <li key={c.id}>
                {i + 1}. <button className="font-medium text-maroon-600 underline" onClick={() => set({ weddingCity: c.id })}>{c.label}</button>: venues and stay typically {c.priceIndex > 1.2 ? "premium" : "moderate"}; {c.seedVendors ? "verified vendors available" : "vendors coming soon"}.
              </li>
            ))}
          </ol>
        </div>
      )}
    </Step>
  );
}

function StepBudget({ config, w, set }: StepProps) {
  const total = w.totalBudget ?? 2_500_000;
  const split = w.budgetSplit ?? Object.fromEntries(config.budgetBuckets.map((b) => [b.id, b.defaultPct]));
  const sum = Object.values(split).reduce((a, b) => a + b, 0);
  useEffect(() => {
    if (!w.budgetSplit) set({ budgetSplit: split });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Step title="What's your budget?" sub="A rough number is fine. The split below drives your budget tracker and the vendors we show you.">
      <div className="card space-y-3">
        <div className="flex items-baseline justify-between">
          <span className="font-serif text-3xl font-semibold">{inrShort(total)}</span>
          <input type="number" className="input w-40 text-right" value={total} step={50000} min={100000} onChange={(e) => set({ totalBudget: Number(e.target.value) })} aria-label="Total budget in rupees" />
        </div>
        <input type="range" min={500000} max={20000000} step={100000} value={total} onChange={(e) => set({ totalBudget: Number(e.target.value) })} className="w-full accent-maroon-600" aria-label="Budget slider" />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">How flexible?</span>
          {([0, 10, 20] as const).map((f) => (
            <Pill key={f} on={(w.flexibilityPct ?? 10) === f} onClick={() => set({ flexibilityPct: f })}>
              {f === 0 ? "Fixed" : `+${f}%`}
            </Pill>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-serif font-semibold">Suggested split</h3>
          <span className={cx("chip", sum === 100 ? "bg-henna-100 text-henna-600" : "bg-risk-100 text-risk-600")}>{sum}% allocated</span>
        </div>
        <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {config.budgetBuckets.map((b) => (
            <div key={b.id} className="flex items-center gap-2 text-sm">
              <span className="w-36 shrink-0">{b.label}</span>
              <input type="number" min={0} max={100} className="input w-16 px-2 py-1 text-right" value={split[b.id] ?? 0} onChange={(e) => set({ budgetSplit: { ...split, [b.id]: Number(e.target.value) } })} aria-label={`${b.label} percent`} />
              <span className="w-8 text-muted">%</span>
              <span className="ml-auto text-muted">{inrShort(Math.round((total * (split[b.id] ?? 0)) / 100))}</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">Keep 8–10% as contingency for overtime, extra guests and last-minute changes.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <span className="label">Who is paying?</span>
          <div className="flex flex-wrap gap-2">
            {(["couple", "parents", "shared"] as const).map((f) => (
              <Pill key={f} on={(w.fundedBy ?? "shared") === f} onClick={() => set({ fundedBy: f })}>
                {f === "couple" ? "Couple" : f === "parents" ? "Parents" : "Shared"}
              </Pill>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="label">Primary contact can approve payments up to</span>
          <input type="number" className="input" step={10000} value={w.approvalLimit ?? config.marketplace.defaultApprovalLimit} onChange={(e) => set({ approvalLimit: Number(e.target.value) })} />
          <span className="text-xs text-muted">Anything above {inr(w.approvalLimit ?? config.marketplace.defaultApprovalLimit)} needs the bride or groom to approve.</span>
        </label>
      </div>
    </Step>
  );
}

const RELATIONS = ["self", "parent", "sibling", "cousin", "uncle/aunt", "friend", "planner", "other"];
const PLAN_ROLES = ["decision_maker", "payer", "logistics", "guest_handling"];

function StepContacts({ contacts, setContacts, routing, setRouting, categories }: { contacts: Partial<Contact>[]; setContacts: (c: Partial<Contact>[]) => void; routing: RoutingRule[]; setRouting: (r: RoutingRule[]) => void; categories: VendorCategory[] }) {
  const upd = (i: number, patch: Partial<Contact>) => setContacts(contacts.map((c, j) => (j === i ? { ...c, ...patch } : patch.isPrimary ? { ...c, isPrimary: false } : c)));
  const routable = ["caterer", "venue", "decorator", "photographer", "officiant", "guest_stay"];
  return (
    <Step title="Who's involved?" sub="Vendors call the primary contact by default, so you're not interrupted at work. You can send specific categories to someone else.">
      {contacts.map((c, i) => (
        <div key={c.id ?? i} className={cx("card", c.isPrimary && "border-maroon-500")}>
          <div className="mb-3 flex items-center gap-2">
            <span className="font-medium">{c.isOwner ? (c.side === "bride" ? "Bride" : "Groom") : c.isPrimary ? "Primary contact" : "Family member"}</span>
            {c.isPrimary && <span className="chip bg-maroon-100 text-maroon-700">Gets vendor calls</span>}
            {!c.isOwner && !c.isPrimary && (
              <button className="btn-ghost ml-auto py-1 text-xs" onClick={() => setContacts(contacts.filter((_, j) => j !== i))}>
                Remove
              </button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <input className="input" placeholder="Full name" value={c.name ?? ""} onChange={(e) => upd(i, { name: e.target.value })} aria-label="Name" />
            <input className="input" placeholder="Phone (+91…)" inputMode="tel" value={c.phone ?? ""} onChange={(e) => upd(i, { phone: e.target.value })} aria-label="Phone" />
            <input className="input" placeholder="Email (optional)" value={c.email ?? ""} onChange={(e) => upd(i, { email: e.target.value })} aria-label="Email" />
            <select className="input" value={c.side} onChange={(e) => upd(i, { side: e.target.value as Contact["side"] })} aria-label="Side">
              <option value="bride">Bride&apos;s side</option>
              <option value="groom">Groom&apos;s side</option>
              <option value="both">Both</option>
            </select>
            <select className="input" value={c.relation} onChange={(e) => upd(i, { relation: e.target.value })} aria-label="Relation">
              {RELATIONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <select className="input" value={c.language} onChange={(e) => upd(i, { language: e.target.value })} aria-label="Preferred language">
              {[["en", "English"], ["hi", "Hindi"], ["ur", "Urdu"], ["te", "Telugu"], ["ta", "Tamil"], ["bn", "Bengali"], ["mr", "Marathi"], ["ml", "Malayalam"]].map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
            <div className="flex flex-wrap gap-1 sm:col-span-2">
              {PLAN_ROLES.map((r) => {
                const on = c.planningRoles?.includes(r);
                return (
                  <button key={r} type="button" onClick={() => upd(i, { planningRoles: on ? c.planningRoles!.filter((x) => x !== r) : [...(c.planningRoles ?? []), r] })} className={cx("chip border", on ? "border-maroon-500 bg-maroon-50 text-maroon-700" : "border-line text-muted")}>
                    {r.replace("_", " ")}
                  </button>
                );
              })}
            </div>
            <input className="input" placeholder="Best hours, e.g. 6–9 PM" value={c.contactHours ?? ""} onChange={(e) => upd(i, { contactHours: e.target.value })} aria-label="Contact hours" />
          </div>
          {!c.isOwner && !c.isPrimary && (
            <button className="btn-ghost mt-2 text-xs" onClick={() => upd(i, { isPrimary: true })}>
              Make primary contact
            </button>
          )}
        </div>
      ))}
      <button className="btn-secondary" onClick={() => setContacts([...contacts, { id: `tmp_${Date.now()}`, name: "", side: "groom", relation: "parent", phone: "", language: "hi", planningRoles: [] }])}>
        + Add family member or planner
      </button>

      <div className="card">
        <h3 className="font-serif font-semibold">Who should vendors call?</h3>
        <p className="text-sm text-muted">Default: the primary contact. Change it for specific categories, for example send caterer tastings to the groom&apos;s mother.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {routable.map((cat) => (
            <label key={cat} className="flex items-center gap-2 text-sm">
              <span className="w-32 shrink-0">{categories.find((c) => c.id === cat)?.label}</span>
              <select className="input py-1" value={routing.find((r) => r.categoryId === cat)?.contactId ?? ""} onChange={(e) => setRouting([...routing.filter((r) => r.categoryId !== cat), { categoryId: cat, contactId: e.target.value }])}>
                <option value="">Primary contact</option>
                {contacts.filter((c) => c.name).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </div>
    </Step>
  );
}

function StepDates({ w, set, weddingId }: { w: Partial<Wedding>; set: (p: Partial<Wedding>) => void; weddingId: string }) {
  const [mode, setMode] = useState<"decided" | "consult">(w.mainDate ? "decided" : "decided");
  const [insights, setInsights] = useState<DateInsight[]>([]);
  const candidates = useMemo(() => {
    if (!w.mainDate) return [];
    const d = new Date(`${w.mainDate}T00:00:00Z`);
    return [-14, -7, 0, 7, 14].map((o) => new Date(d.getTime() + o * 86400000).toISOString().slice(0, 10));
  }, [w.mainDate]);

  useEffect(() => {
    if (!candidates.length) return;
    api<DateInsight[]>(`/api/weddings/${weddingId}/date-insight?dates=${candidates.join(",")}`).then(setInsights).catch(() => {});
  }, [candidates, weddingId]);

  return (
    <Step title="When is the wedding?" sub="Pick the main ceremony date. We'll schedule the other events around it.">
      <div className="flex gap-2">
        <Pill on={mode === "decided"} onClick={() => setMode("decided")}>I have a date</Pill>
        <Pill on={mode === "consult"} onClick={() => setMode("consult")}>Help me find an auspicious date</Pill>
      </div>
      {mode === "decided" ? (
        <>
          <label className="block max-w-xs">
            <span className="label">Main ceremony date</span>
            <input type="date" className="input" value={w.mainDate ?? ""} onChange={(e) => set({ mainDate: e.target.value })} />
          </label>
          {insights.length > 0 && <DateInsightPanel insights={insights} selected={w.mainDate} onPick={(d) => set({ mainDate: d })} />}
        </>
      ) : (
        <Consultation weddingId={weddingId} w={w} onAccept={(d) => { set({ mainDate: d }); setMode("decided"); }} />
      )}
    </Step>
  );
}

function DateInsightPanel({ insights, selected, onPick }: { insights: DateInsight[]; selected?: string; onPick: (d: string) => void }) {
  return (
    <div className="card overflow-x-auto">
      <h3 className="font-serif font-semibold">Date insight</h3>
      <p className="text-sm text-muted">Season demand, share of venues still free, and the typical price multiplier, compared with nearby dates.</p>
      <table className="mt-3 w-full min-w-[520px] text-sm">
        <thead className="text-left text-xs text-muted">
          <tr>
            <th className="py-1">Date</th>
            <th>Demand</th>
            <th>Venues free</th>
            <th>Price</th>
            <th>Heads-up</th>
          </tr>
        </thead>
        <tbody>
          {insights.map((i) => (
            <tr key={i.date} className={cx("border-t border-line", i.date === selected && "bg-maroon-50")}>
              <td className="py-2">
                <button className="font-medium text-maroon-600 hover:underline" onClick={() => onPick(i.date)}>
                  {fmtDate(i.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
                </button>
              </td>
              <td>{i.demandLabel}</td>
              <td>{i.venueAvailabilityPct}%</td>
              <td className={i.priceMultiplier > 1.1 ? "text-risk-600" : i.priceMultiplier < 1 ? "text-henna-600" : ""}>{i.priceMultiplier.toFixed(2)}×</td>
              <td className="text-xs">{i.conflicts.length ? i.conflicts.map((c) => c.label).join(", ") : <span className="text-muted">—</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Officiant = { id: string; name: string; rating: number; reviewCount: number; attrs: { tradition?: string; languages?: string[]; consultFee?: number; rituals?: string[] } };

/** Pandit / maulvi consultation flow (brief §5 step 7). Officiant's date proposals are simulated in demo mode. */
function Consultation({ weddingId, w, onAccept }: { weddingId: string; w: Partial<Wedding>; onAccept: (d: string) => void }) {
  const [list, setList] = useState<Officiant[]>([]);
  const [chosen, setChosen] = useState<Officiant | null>(null);
  const [slot, setSlot] = useState("");
  const [birth, setBirth] = useState("");
  const [windowFrom, setWindowFrom] = useState("");
  const [proposals, setProposals] = useState<DateInsight[] | null>(null);
  const traditions = (w.traditionIds ?? []).filter((t) => t === "hindu" || t === "muslim").join(",");

  useEffect(() => {
    api<{ vendors: Officiant[] }>(`/api/vendors?category=officiant&city=${w.weddingCity ?? ""}${traditions ? `&tradition=${traditions}` : ""}&sort=rating`).then((r) => setList(r.vendors.slice(0, 6)));
  }, [w.weddingCity, traditions]);

  const slots = [1, 2, 3].flatMap((d) => {
    const day = new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
    return [`${day} 11:00`, `${day} 19:00`];
  });

  async function book() {
    // Simulated officiant response: 3 dates (weekends) in the preferred window, avoiding flagged periods.
    const start = windowFrom || new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10);
    const picks: string[] = [];
    for (let i = 0; picks.length < 6 && i < 120; i++) {
      const d = new Date(new Date(`${start}T00:00:00Z`).getTime() + i * 86400000);
      if (d.getUTCDay() === 0 || d.getUTCDay() === 6) picks.push(d.toISOString().slice(0, 10));
    }
    const ins = await api<DateInsight[]>(`/api/weddings/${weddingId}/date-insight?dates=${picks.join(",")}`);
    setProposals(ins.filter((i) => !i.conflicts.some((c) => c.severity === "warning")).slice(0, 3));
  }

  if (proposals)
    return (
      <div className="card">
        <p className="text-sm">
          <b>{chosen?.name}</b> suggested these dates after your consultation:
        </p>
        <DateInsightPanel insights={proposals} onPick={onAccept} />
        <p className="mt-2 text-xs text-muted">Demo mode: these dates are simulated. Tap a date to accept it, and every event date updates.</p>
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {list.map((o) => (
          <button key={o.id} type="button" onClick={() => setChosen(o)} className={cx("rounded-xl border p-3 text-left", chosen?.id === o.id ? "border-maroon-600 bg-maroon-50" : "border-line bg-paper hover:border-maroon-500")}>
            <div className="font-medium">{o.name}</div>
            <div className="text-xs text-muted">
              ★ {o.rating} ({o.reviewCount}) · {o.attrs.languages?.join(", ")} · consultation {inr(o.attrs.consultFee)}
            </div>
            <div className="text-xs text-muted">{o.attrs.rituals?.join(" · ")}</div>
          </button>
        ))}
        {!list.length && <p className="text-sm text-muted">Loading officiants…</p>}
      </div>
      {chosen && (
        <div className="card grid gap-3 sm:grid-cols-3">
          <label>
            <span className="label">Video call slot</span>
            <select className="input" value={slot} onChange={(e) => setSlot(e.target.value)}>
              <option value="">Pick a slot…</option>
              {slots.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">Preferred window from</span>
            <input type="date" className="input" value={windowFrom} onChange={(e) => setWindowFrom(e.target.value)} />
          </label>
          <label>
            <span className="label">Kundli / birth details (optional)</span>
            <input className="input" value={birth} onChange={(e) => setBirth(e.target.value)} placeholder="DOB, time, place" />
          </label>
          <button className="btn-primary sm:col-span-3" disabled={!slot} onClick={book}>
            Book consultation ({inr(chosen.attrs.consultFee)}) and get dates
          </button>
        </div>
      )}
    </div>
  );
}

function StepStyle({ w, set }: { w: Partial<Wedding>; set: (p: Partial<Wedding>) => void }) {
  const p = w.preferences ?? {};
  const setP = (patch: Partial<Wedding["preferences"]>) => set({ preferences: { ...p, ...patch } });
  return (
    <Step title="Your style" sub="Optional. This shapes vendor suggestions and what the assistant recommends.">
      <div>
        <span className="label">Vibe</span>
        <div className="flex flex-wrap gap-2">
          {["traditional", "modern", "minimal", "royal"].map((v) => (
            <Pill key={v} on={p.vibe === v} onClick={() => setP({ vibe: v })}>
              {v[0].toUpperCase() + v.slice(1)}
            </Pill>
          ))}
        </div>
      </div>
      <label className="block">
        <span className="label">Colour palette</span>
        <input className="input" value={p.palette ?? ""} onChange={(e) => setP({ palette: e.target.value })} placeholder="e.g. ivory, gold and blush" />
      </label>
      <label className="block">
        <span className="label">Must-haves</span>
        <textarea className="input" value={p.mustHaves ?? ""} onChange={(e) => setP({ mustHaves: e.target.value })} />
      </label>
      <label className="block">
        <span className="label">Non-negotiables</span>
        <textarea className="input" value={p.nonNegotiables ?? ""} onChange={(e) => setP({ nonNegotiables: e.target.value })} />
      </label>
      <label className="block">
        <span className="label">Sensitivities</span>
        <textarea className="input" value={p.sensitivities ?? ""} onChange={(e) => setP({ sensitivities: e.target.value })} placeholder="e.g. no alcohol at the pheras, no music during prayer times" />
      </label>
    </Step>
  );
}

function StepReview({ w, events, contacts, config, goTo }: { w: Partial<Wedding>; events: EditableEvent[]; contacts: Partial<Contact>[]; config: Config; goTo: (n: number) => void }) {
  const city = (id?: string) => config.cities.find((c) => c.id === id)?.label ?? "—";
  const rows: [string, string, number][] = [
    ["Couple", `${w.coupleNames?.bride} & ${w.coupleNames?.groom}`, 1],
    ["Tradition", [...(w.traditionIds ?? []).map((t) => config.traditions.find((x) => x.id === t)?.label), ...(w.communityIds ?? []).map((c) => config.traditions.flatMap((t) => t.communities).find((x) => x.id === c)?.label)].filter(Boolean).join(", "), 1],
    ["Home cities", `${city(w.brideCity)} (bride) · ${city(w.groomCity)} (groom)`, 2],
    ["Wedding city", city(w.weddingCity), 3],
    ["Budget", `${inrShort(w.totalBudget)} · ${w.flexibilityPct ? `+${w.flexibilityPct}% flexible` : "fixed"} · paid by ${w.fundedBy}`, 4],
    ["Events", `${events.filter((e) => e.enabled).length} events · peak ${Math.max(0, ...events.filter((e) => e.enabled).map((e) => e.guestsBride + e.guestsGroom))} guests`, 5],
    ["Primary contact", contacts.find((c) => c.isPrimary)?.name || "—", 6],
    ["Main date", fmtDate(w.mainDate), 7],
    ["Style", [w.preferences?.vibe, w.preferences?.palette].filter(Boolean).join(" · ") || "—", 8],
  ];
  return (
    <Step title="Looks good?" sub="You can change any of this later from your workspace.">
      <dl className="card divide-y divide-line p-0 sm:p-0">
        {rows.map(([k, v, s]) => (
          <div key={k} className="flex items-center gap-3 px-4 py-3">
            <dt className="w-32 shrink-0 text-sm text-muted">{k}</dt>
            <dd className="flex-1 text-sm">{v}</dd>
            <button className="btn-ghost py-1 text-xs" onClick={() => goTo(s)}>
              Edit
            </button>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted">Next, we&apos;ll create your checklist, working back from your date, and show what to book first.</p>
    </Step>
  );
}
