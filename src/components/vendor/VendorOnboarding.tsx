"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { lookupPincodeLocal } from "@/domain/pincode";
import { categories, cities, capacityLabel, emptyPackage, emptyProfile, specialties, stages, statusLabel, restoreDraft, validateStage,
  type Profile, type Application } from "@/domain/vendorApplication";
import { api } from "@/lib/api";
import { cx, fmtDate, inr } from "@/lib/format";
import { Icon } from "../Icon";
import { ProfileCard } from "./ProfileCard";

type Editor = { p: Profile; set: (patch: Partial<Profile>) => void };
const toggle = (values: string[], value: string) => values.includes(value) ? values.filter(x => x !== value) : [...values, value];
const titles = ["What do you do best?", "Where can you work?", "How do you charge?", "Show couples your work", "Review your listing"];
const descriptions = [
  "Pick a primary service. We’ll tailor the next steps to your business.",
  "We’ll use your service areas, capacity and unavailable dates to match you with weddings.",
  "Give couples a starting point. You can add up to three options or quote each wedding individually.",
  "Introduce your team and give couples a way to reach you.",
  "Check your public listing and private details before sending them for review.",
];

export function VendorOnboarding({ initial, user }: { initial: Application | null; user: { id: string; name?: string; email?: string } | null }) {
  const fresh = () => ({ ...emptyProfile(), contact: user?.name || "", email: user?.email || "" });
  const [application, setApplication] = useState(initial);
  const [editing, setEditing] = useState(!initial);
  const [p, setProfile] = useState(initial?.profile ?? fresh());
  const [step, setStep] = useState(0);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [ready, setReady] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const key = "taiyaari-vendor-v1-" + (user?.id ?? "device");
  const set = (patch: Partial<Profile>) => { setProfile(prev => ({ ...prev, ...patch })); setError(""); };
  const firstInvalid = stages.slice(0, 4).findIndex((_, i) => !!validateStage(p, i));
  const unlocked = firstInvalid < 0 ? 4 : firstInvalid;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const draft = JSON.parse(raw);
        const restored = restoreDraft(initial?.profile ?? fresh(), draft?.data);
        if (restored && Date.now() - draft.at < 7 * 86400000 && draft.revision === (initial?.revision ?? 0)) {
          const invalid = stages.slice(0, 4).findIndex((_, i) => !!validateStage(restored, i));
          setProfile(restored);
          setStep(Math.min(invalid < 0 ? 3 : invalid, Math.max(0, Math.floor(Number(draft.step) || 0))));
          setSaved("Draft restored on this device");
        } else localStorage.removeItem(key);
      }
    } catch { setSaved("Draft storage unavailable"); }
    setReady(true);
  }, [key]);

  useEffect(() => {
    if (!ready || !editing || !p.business && !p.category) return;
    // Never store the contact section or consent in browser storage.
    const { phone, email, contact, ...data } = p;
    try {
      localStorage.setItem(key, JSON.stringify({ data, step, at: Date.now(), revision: application?.revision ?? 0 }));
      setSaved("Draft saved here · excludes contact details");
    } catch { setSaved("Draft storage unavailable"); }
  }, [ready, editing, p, step, key, application]);

  function go(next: number) {
    setError("");
    setStep(next);
    requestAnimationFrame(() => { heading.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); });
  }
  function clearDraft() {
    try { localStorage.removeItem(key); } catch {}
    setSaved("");
    setConsent(false);
  }
  async function submit() {
    if (busy || !ready) return;
    if (firstInvalid !== -1 && firstInvalid <= step) {
      if (firstInvalid !== step) go(firstInvalid);
      setError(validateStage(p, firstInvalid));
      return;
    }
    if (step < 4) return go(step + 1);
    if (!consent) return setError("Please confirm you’re authorised to submit this listing.");
    setBusy(true);
    try {
      const result = await api<Application>("/api/vendor-application", "POST", { profile: p, consent, revision: application?.revision ?? 0 });
      clearDraft();
      setApplication(result);
      setProfile(result.profile);
      setEditing(false);
      go(0);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  async function withdraw() {
    if (!application || !confirm("Delete this application and remove the listing from future searches? This cannot be undone.")) return;
    setBusy(true);
    try {
      await api("/api/vendor-application", "DELETE", { revision: application.revision });
      clearDraft();
      setProfile(fresh());
      setApplication(null);
      setEditing(true);
      go(0);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  if (application && !editing) return (
    <main className="motion-enter mx-auto grid max-w-5xl items-start gap-8 px-4 py-10 lg:grid-cols-[1fr_380px]">
      <section className="space-y-5">
        <span className="chip bg-henna-100 px-3 py-1.5 text-henna-600"><Icon name="check" />{statusLabel[application.status]}</span>
        <h1 className="font-serif text-4xl" ref={heading} tabIndex={-1}>
          {application.status === "approved" ? "Your listing is live" : application.status === "changes" ? "Your listing needs a few edits" : "Application received"}
        </h1>
        <p className="text-muted">{application.status === "approved" ? "Couples can now find your business in matching wedding plans." : application.status === "changes" ? "Update your profile and resubmit it for review." : "Your listing stays private while the team reviews it. Return here to check its status."}</p>
        {application.feedback && <p className="rounded-lg bg-warn-100 p-4 [overflow-wrap:anywhere]">{application.feedback}</p>}
        <p className="text-sm text-muted">Submitted {fmtDate(application.submittedAt)} · {application.id}<br />{user ? "Linked to your account." : "Keep this browser’s cookies to manage your application on this device."}</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={busy} onClick={() => { setEditing(true); go(step); }}>Edit application</button>
          <button className="btn-ghost text-risk-600" disabled={busy} onClick={withdraw}>Delete application</button>
        </div>
        {application.status === "approved" && <p className="text-xs text-muted">Resubmitting removes your current listing from search until the new version is approved.</p>}
        {error && <p role="alert" className="text-risk-600">{error}</p>}
      </section>
      <ProfileCard profile={application.profile} />
    </main>
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-medium text-maroon-700"><Icon name="store" />Vendor application</p>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
          <span>{saved}</span>
          {application ? <button disabled={busy} className="underline" onClick={() => { clearDraft(); setProfile(application.profile); setEditing(false); setError(""); }}>Cancel edits</button>
            : (p.business || p.category) && <button disabled={busy} className="underline" onClick={() => { if (confirm("Clear this draft?")) { clearDraft(); setProfile(fresh()); go(0); } }}>Start over</button>}
        </div>
      </div>
      <ol className="mb-8 grid grid-cols-5 gap-1.5 sm:gap-4" aria-label="Application progress">
        {stages.map((name, i) => <li key={name}>
          <button type="button" aria-current={i === step ? "step" : undefined} disabled={busy || i > unlocked} onClick={() => go(i)}
            className={cx("w-full border-t-[3px] pt-3 text-left text-[11px] transition-colors sm:text-sm", i <= step ? "border-maroon-600 text-maroon-700" : "border-line text-muted", i === step && "font-semibold")}>
            <span className="mr-2 hidden sm:inline">{i + 1}.</span>{name}
          </button>
        </li>)}
      </ol>
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1.55fr_1fr] lg:gap-16">
        <form noValidate onSubmit={e => { e.preventDefault(); void submit(); }} className="min-w-0">
          <fieldset disabled={busy || !ready} key={step} className="motion-enter min-w-0 space-y-5">
            <div>
              <h1 ref={heading} tabIndex={-1} className="font-serif text-3xl tracking-tight outline-none sm:text-4xl">{titles[step]}</h1>
              <p className="mt-2 text-muted">{descriptions[step]}</p>
            </div>
            {step === 0 && <Business p={p} set={set} />}
            {step === 1 && <Coverage p={p} set={set} />}
            {step === 2 && <Packages p={p} set={set} />}
            {step === 3 && <Portfolio p={p} set={set} />}
            {step === 4 && <>
              <div className="lg:hidden"><ProfileCard profile={p} /></div>
              <div className="card space-y-3 text-sm [overflow-wrap:anywhere]">
                <p className="flex items-center gap-2 font-semibold"><Icon name="lock" />Private review details</p>
                <p>{p.contact} · {p.email}<br />Business pincode {p.pincode}</p>
                <p>Unavailable dates · {p.blockedDates.map(d => fmtDate(d)).join(", ") || "None added"}</p>
                <button type="button" onClick={() => go(3)} className="text-maroon-700 underline">Edit details</button>
              </div>
              <p className="text-sm text-muted">{user ? "You can manage this application from your account." : "This application will be linked to this browser. Keep your cookies to return to it."}</p>
              {application?.status === "approved" && <p className="rounded-lg bg-warn-100 p-3 text-sm">Your listing will be hidden until these edits are approved.</p>}
              <label className="flex items-start gap-3 text-sm leading-relaxed">
                <input type="checkbox" className="mt-1 size-4 shrink-0 accent-maroon-600" checked={consent} onChange={e => { setConsent(e.target.checked); setError(""); }} />
                <span>I represent this business, agree to the <Link className="underline" href="/privacy" target="_blank">privacy terms</Link> and consent to publishing this profile, including the business phone number, after review.</span>
              </label>
            </>}
          </fieldset>
          {error && <p className="mt-4 rounded-lg bg-risk-100 p-3 text-sm text-risk-600" role="alert">{error}</p>}
          <div className="mt-6 flex items-center justify-between gap-2 border-t border-line pt-5">
            {step > 0 ? <button type="button" disabled={busy} onClick={() => go(step - 1)} className="btn-secondary">Back</button> : <span className="text-xs text-muted">Step 1 of 5</span>}
            <button className="btn-primary min-h-11 px-5" type="submit" disabled={busy || !ready}>
              {busy ? "Submitting…" : step === 4 ? "Submit for review" : "Continue"}<Icon name="arrow" />
            </button>
          </div>
        </form>
        <aside className={cx("min-w-0 space-y-3 lg:sticky lg:top-6", step === 4 && "hidden lg:block")}>
          <h2 className="flex items-center gap-2 text-sm font-medium text-muted"><Icon name="sparkle" />What couples will see</h2>
          <ProfileCard profile={p} preview />
          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted"><Icon name="shield" className="shrink-0" />Your profile stays private until our team approves it. No bank details or identity documents needed here.</p>
        </aside>
      </div>
    </main>
  );
}

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={active} onClick={onClick}
    className={cx("inline-flex min-h-9 items-center gap-1 rounded-full border px-3 py-1 text-sm", active ? "border-maroon-600 bg-maroon-50 text-maroon-700" : "border-line bg-paper hover:border-maroon-500")}>
    {active && <Icon name="check" size={14} />}{children}
  </button>;
}

function Business({ p, set }: Editor) {
  const [all, setAll] = useState(false);
  const selected = categories.find(c => c.id === p.category);
  const featured = categories.slice(0, 7);
  const visible = all ? categories : selected && !featured.includes(selected) ? [...featured, selected] : featured;
  return <>
    <label className="block"><span className="label">Business name</span>
      <input className="input" autoComplete="organization" placeholder="e.g. Gulmohar Studio" maxLength={80} value={p.business} onChange={e => set({ business: e.target.value })} />
    </label>
    <fieldset>
      <legend className="label">Primary service</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {visible.map(c => <button key={c.id} type="button" aria-pressed={p.category === c.id}
          onClick={() => { if (p.category !== c.id) set({ category: c.id, specialties: [], capacity: "", custom: "", packages: [emptyPackage()], quoteOnly: false }); }}
          className={cx("flex min-h-14 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm", p.category === c.id ? "border-maroon-600 bg-maroon-50 font-semibold text-maroon-700" : "border-line bg-paper hover:border-maroon-500")}>
          {c.label}{p.category === c.id && <Icon name="check" className="shrink-0" />}
        </button>)}
        <button className="btn-ghost min-h-14 border border-dashed border-line" type="button" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `All ${categories.length} services`}<Icon name="chevron" /></button>
      </div>
      {p.packages.some(o => o.name || o.price || o.includes) && <p className="mt-2 text-xs text-muted">Changing your service resets your packages, capacity and specialities.</p>}
    </fieldset>
    {p.category && <div key={p.category} className="motion-enter space-y-3">
      {specialties[p.category] && <fieldset><legend className="label">Your specialities (optional)</legend>
        <div className="flex flex-wrap gap-2">{specialties[p.category].map(s => <Choice key={s} active={p.specialties.includes(s)} onClick={() => set({ specialties: toggle(p.specialties, s) })}>{s}</Choice>)}</div>
      </fieldset>}
      <label className="block"><span className="label">Signature service (optional)</span><input className="input" value={p.custom} maxLength={100} placeholder="What makes your work distinctive?" onChange={e => set({ custom: e.target.value })} /></label>
    </div>}
  </>;
}

function Coverage({ p, set }: Editor) {
  const [date, setDate] = useState("");
  const pin = lookupPincodeLocal(p.pincode);
  const capacity = capacityLabel(p.category);
  function base(city: string) { set({ city, areas: p.areas.filter(area => area !== city) }); }
  return <>
    <div className="grid gap-4 sm:grid-cols-2">
      <label><span className="label">Business pincode</span>
        <input className="input" inputMode="numeric" autoComplete="postal-code" value={p.pincode} onChange={e => {
          const pincode = e.target.value.replace(/\D/g, "").slice(0, 6);
          const found = lookupPincodeLocal(pincode)?.city;
          set({ pincode });
          if (found && !p.city && cities.some(c => c.id === found)) base(found);
        }} />
      </label>
      <label><span className="label">Base city</span>
        <select className="input" value={p.city} onChange={e => base(e.target.value)}><option value="">Select city</option>{cities.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
      </label>
    </div>
    {pin?.area && <p className="text-sm text-muted">{pin.area} · {pin.state}</p>}
    <fieldset>
      <legend className="label">Other cities you serve (optional)</legend>
      <div className="flex flex-wrap gap-1.5">
        {cities.filter(c => c.id !== p.city).map(c => <Choice key={c.id} active={p.areas.includes(c.id)} onClick={() => set({ areas: toggle(p.areas, c.id) })}>{c.label}</Choice>)}
      </div>
    </fieldset>
    {capacity && <label className="block"><span className="label">{capacity}</span><input className="input" inputMode="numeric" value={p.capacity} maxLength={6} onChange={e => set({ capacity: e.target.value })} /></label>}
    <label className="block"><span className="label">Travel and extra charges (optional)</span>
      <input className="input" value={p.travel} maxLength={140} placeholder="e.g. Travel within Jaipur included" onChange={e => set({ travel: e.target.value })} />
    </label>
    <div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1"><span className="label">Unavailable date (optional)</span>
          <input type="date" className="input min-w-0" value={date} onChange={e => setDate(e.target.value)} />
        </label>
        <button type="button" className="btn-secondary" disabled={!date || p.blockedDates.includes(date) || p.blockedDates.length >= 30}
          onClick={() => { set({ blockedDates: [...p.blockedDates, date].sort() }); setDate(""); }}>Block date</button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">{p.blockedDates.map(d => <button type="button" key={d} aria-label={`Remove ${d}`} className="chip min-h-8 bg-rule px-3" onClick={() => set({ blockedDates: toggle(p.blockedDates, d) })}>{fmtDate(d)} <Icon name="x" size={13} /></button>)}</div>
      <p className="text-xs text-muted">Block up to 30 booked dates. Couples won’t see your private calendar.</p>
    </div>
  </>;
}

function Packages({ p, set }: Editor) {
  const unit = categories.find(c => c.id === p.category)?.unit;
  function edit(i: number, patch: Partial<Profile["packages"][number]>) {
    set({ packages: p.packages.map((o, j) => j === i ? { ...o, ...patch } : o) });
  }
  return <>
    <div className="flex flex-wrap gap-2">
      <Choice active={!p.quoteOnly} onClick={() => set({ quoteOnly: false, packages: p.packages.length ? p.packages : [emptyPackage()] })}>Show prices</Choice>
      <Choice active={p.quoteOnly} onClick={() => set({ quoteOnly: true })}>Custom quotes only</Choice>
    </div>
    {p.quoteOnly ? <p className="motion-enter card text-sm">Couples will see “Custom quote” and can contact you about their event. Any package details you entered will be left out.</p> : <>
      {p.packages.map((o, i) => <section key={i} className="card motion-enter space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl">Package {i+1}</h2>
          {p.packages.length > 1 && <button type="button" className="btn-ghost text-risk-600" aria-label={`Remove package ${i+1}`} onClick={() => set({ packages: p.packages.filter((_, j) => i !== j) })}>Remove</button>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label><span className="label">Package name</span><input className="input" maxLength={60} value={o.name} placeholder="e.g. Signature" onChange={e => edit(i, { name: e.target.value })} /></label>
          <label><span className="label">Price (₹){unit}</span><input className="input" inputMode="numeric" maxLength={9} value={o.price} onChange={e => edit(i, { price: e.target.value.replace(/[, ]/g, "") })} /></label>
        </div>
        <label className="block"><span className="label">What’s included?</span><textarea className="input resize-y" maxLength={350} rows={3} value={o.includes} placeholder="List the services, quantities and any exclusions." onChange={e => edit(i, { includes: e.target.value })} /></label>
        {p.category === "caterer" && Number(o.price) > 0 && <p className="text-sm text-henna-600">For {Math.min(Number(p.capacity),100)} plates, this works out to {inr(Number(o.price) * Math.min(Number(p.capacity),100))} before extras.</p>}
      </section>)}
      {p.packages.length < 3 && <button type="button" className="btn-secondary" onClick={() => set({ packages: [...p.packages, emptyPackage()] })}><Icon name="plus" />Add another package</button>}
    </>}
  </>;
}

function Portfolio({ p, set }: Editor) {
  return <>
    <label className="block"><span className="label">About your business · {p.about.length}/600</span>
      <textarea className="input resize-y" rows={4} maxLength={600} value={p.about} placeholder="Tell couples about your experience, your approach and the weddings you love. At least 30 characters." onChange={e => set({ about: e.target.value })} />
    </label>
    <label className="block"><span className="label">Portfolio or Instagram link (optional)</span>
      <input className="input" type="url" value={p.portfolio} placeholder="https://" maxLength={350} onChange={e => set({ portfolio: e.target.value })} />
    </label>
    <label className="block"><span className="label">Business mobile · visible to couples</span>
      <input className="input" type="tel" value={p.phone} maxLength={24} placeholder="+91" onChange={e => set({ phone: e.target.value })} />
    </label>
    <fieldset className="grid gap-3 rounded-lg border border-line p-4 sm:grid-cols-2">
      <legend className="px-2 text-sm font-semibold">Private contact for review</legend>
      <label><span className="label">Your name</span><input className="input" autoComplete="name" value={p.contact} maxLength={80} onChange={e => set({ contact: e.target.value })} /></label>
      <label><span className="label">Email</span><input className="input" type="email" autoComplete="email" value={p.email} maxLength={160} onChange={e => set({ email: e.target.value })} /></label>
    </fieldset>
  </>;
}
