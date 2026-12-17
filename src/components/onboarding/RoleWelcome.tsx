"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { User } from "@/domain/types";
import { api } from "@/lib/api";
import { cx } from "@/lib/format";
import { Icon } from "../Icon";

const roles = [
  { id: "couple", label: "We’re getting married", detail: "Create our wedding plan", icon: "heart", action: "Start our plan" },
  { id: "family", label: "I’m family or a friend", detail: "Join a wedding by invitation", icon: "users", action: "Open invitation" },
  { id: "planner", label: "I’m a wedding planner", detail: "Coordinate a couple’s celebration", icon: "clipboard", action: "Plan a wedding" },
  { id: "vendor", label: "I’m a vendor", detail: "List my business for couples", icon: "store", action: "Set up my listing" },
] as const;
type Role = typeof roles[number]["id"];
type Account = Pick<User, "name" | "roleType" | "productEmails"> & { consented: boolean; hasPlan: boolean };

const slides = [
  { title: "Couples", headline: "Your wedding, together.", text: "Choose ceremonies, split the budget, compare vendors and design invitations. Bring people into your plan and decide who does what.", tone: "#701e39", caption: "Save the date", name: "Ananya & Rohan", lines: ["14 February · Jaipur", "Mehendi   ·   Sangeet   ·   Pheras"], icon: "heart" },
  { title: "Family and friends", headline: "A place for every guest.", text: "Join through a personal invitation. Add your guests, follow RSVPs and keep track of pickups, hotel rooms and the tasks you’ve been given.", tone: "#354f46", caption: "Guest list", name: "The Mehra family", lines: ["4 attending · 2 rooms", "Train arrival   ·   10 am"], icon: "users" },
  { title: "Wedding planners", headline: "Every event in order.", text: "Start a plan or join as an invited coordinator. Organise menus, assign tasks and adjust the wedding day schedule as plans change.", tone: "#493858", caption: "Day of the wedding", name: "The ceremony", lines: ["4 pm   ·   Baraat arrives", "5 pm   ·   Exchange of garlands"], icon: "calendar" },
  { title: "Vendors", headline: "Show couples your work.", text: "Set your service area, add packages, share a portfolio and block dates. Reviewed listings appear in plans that match your business.", tone: "#783d2c", caption: "Photography", name: "Gulmohar Studio", lines: ["Jaipur   ·   Udaipur", "Candid photography & film"], icon: "store" },
  { title: "Primary contacts", headline: "Keep decisions moving.", text: "The couple can name a trusted family member to handle callbacks, track quotes and review payments within their approval limit.", tone: "#2e455c", caption: "Vendor follow-up", name: "Catering tasting", lines: ["Tomorrow   ·   11 am", "Review menu and final quote"], icon: "phone" },
] as const;

function Stationery({ slide }: { slide: typeof slides[number] }) {
  return <div className="relative mx-auto flex w-full max-w-[390px] items-center justify-center py-7 sm:py-10" aria-hidden>
    <svg className="pointer-events-none absolute inset-0 size-full text-marigold-400" viewBox="0 0 390 300" fill="none" stroke="currentColor">
      <path d="M18 290V145Q18 81 78 74Q86 43 125 41Q167 42 195 7Q223 42 265 41Q304 43 312 74Q372 81 372 145V290" />
      <path d="M8 290V145Q8 75 70 66Q80 32 125 32Q167 32 195 0Q223 32 265 32Q310 32 320 66Q382 75 382 145V290" strokeDasharray="2 5" />
      {[0,1].map(i => <g key={i} transform={i ? "translate(390 0) scale(-1 1)" : undefined}>
        <path d="M0 35Q33 94 93 0 M0 44Q33 106 104 0" />
        {[15,33,51,69].map((x,j) => <g key={x} transform={`translate(${x} ${[54,61,52,36][j]})`}>
          <path d={`M0 0 V${32 + j*9}`} /><circle cy={34 + j*9} r="4" fill="#f1c375" />
        </g>)}
        <path d="M4 295 Q66 245 34 167" />
        {[0,1,2,3].map(j => <path key={j} d="M0 0 Q-26 -4 -22 -25 Q-5 -23 0 0 Q22 -17 25 -7 Q19 4 0 0" transform={`translate(${[24,36,42,42][j]} ${278-j*22}) rotate(${20-j*12})`} fill="currentColor" fillOpacity=".24" />)}
      </g>)}
    </svg>
    <div className="relative mt-7 w-[76%]">
      <div className="absolute inset-0 -rotate-6 rounded-lg border border-marigold-400/80 bg-marigold-100/25" />
      <div className="tour-paper relative rounded-lg bg-paper p-2 text-ink shadow-xl">
        <div className="flex min-h-44 flex-col items-center justify-center gap-3 rounded-sm border border-marigold-400/70 py-5 sm:min-h-56">
          <Icon name={slide.icon} size={23} className="text-maroon-600" />
          <span className="text-[10px] font-semibold tracking-[.18em] text-maroon-700 uppercase">{slide.caption}</span>
          <span className="font-serif text-[clamp(1.2rem,2.1vw,1.75rem)] tracking-tight">{slide.name}</span>
          <span className="text-xs leading-relaxed text-muted">{slide.lines[0]}<br />{slide.lines[1]}</span>
          <span className="flex items-center gap-2 text-marigold-500"><span className="h-px w-8 bg-current"/><Icon name="flower" /><span className="h-px w-8 bg-current"/></span>
        </div>
      </div>
    </div>
  </div>;
}

export function RoleWelcome({ account }: { account: Account | null }) {
  const [who, setWho] = useState<Role>(account?.roleType ?? "couple");
  const [index, setIndex] = useState(Math.max(0, roles.findIndex(r => r.id === who)));
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [name, setName] = useState(account?.name ?? "");
  const [link, setLink] = useState("");
  const [terms, setTerms] = useState(!!account?.consented);
  const [adult, setAdult] = useState(!!account?.consented);
  const [emails, setEmails] = useState(!!account?.productEmails);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const role = roles.find(r => r.id === who)!;
  const slide = slides[index];
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => { if (media.matches) setPaused(true); };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (paused || hover) return;
    const timer = setTimeout(() => setIndex(i => (i+1)%slides.length), 7200);
    return () => clearTimeout(timer);
  }, [paused, hover, index]);

  function show(i: number) {
    setIndex((i + slides.length) % slides.length);
    setPaused(true);
  }
  async function proceed() {
    if (busy) return;
    setError("");
    let invite = "";
    if ((who === "family" || who === "planner") && link.trim()) {
      try {
        const url = new URL(link.trim(), window.location.origin);
        if (url.origin !== window.location.origin || !/^\/join\/[\w-]+\.[\w-]+\.[\w-]+$/.test(url.pathname)) throw Error();
        invite = url.pathname;
      } catch { return setError("Paste the full invitation link for this site, including /join/."); }
    }
    if (who === "family" && !invite && !account) return setError("Ask the couple for your personal invitation link and paste it above.");
    setBusy(true);
    try {
      let destination = who === "vendor" ? "/vendor/onboarding" : "/onboarding/new";
      if (account) {
        const saved = await api<{ redirect: string }>("/api/auth/consent", "POST", { name, terms, adult, productEmails: emails, roleType: who });
        destination = saved.redirect;
      }
      window.location.assign(invite || destination);
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }
  return <main className="mx-auto grid max-w-6xl items-stretch gap-7 px-4 py-6 md:grid-cols-2 md:gap-10 md:py-10 lg:gap-16">
    <form className="motion-enter mx-auto w-full max-w-lg self-center py-2 md:py-6" onSubmit={e => {e.preventDefault(); void proceed();}}>
      <p className="flex items-center gap-2 text-xs font-semibold tracking-[.14em] text-maroon-700 uppercase"><Icon name="flower" />Welcome to Taiyaari</p>
      <h1 className="mt-4 font-serif text-4xl tracking-tight sm:text-5xl">Who are you?</h1>
      <p className="mt-3 text-muted">Choose how you’re part of the wedding.</p>
      <fieldset className="mt-6 grid gap-2.5" disabled={busy}>
        <legend className="sr-only">Your role</legend>
        {roles.map((r, i) => <label key={r.id} className={cx("flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 transition-colors focus-within:ring-2 focus-within:ring-maroon-500 sm:px-4", r.id === who ? "border-maroon-600 bg-maroon-50" : "border-line bg-paper hover:border-maroon-500")}>
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ivory text-maroon-700"><Icon name={r.icon} size={20}/></span>
          <span className="min-w-0 flex-1"><span className="block font-medium">{r.label}</span><span className="block text-sm text-muted">{r.detail}</span></span>
          <input type="radio" name="role" className="size-4 shrink-0 accent-maroon-600" value={r.id} checked={who === r.id} onChange={() => { setWho(r.id); setError(""); show(i); }} />
        </label>)}
      </fieldset>
      {(who === "family" || who === "planner") && <label className="motion-enter mt-4 block"><span className="label">Personal invitation link{(who === "planner" || account) && " (optional)"}</span><input className="input" placeholder="Paste the link from the couple" value={link} onChange={e => { setLink(e.target.value); setError(""); }} /></label>}
      {account && <div className="mt-4 space-y-2 text-sm">
        <label className="block"><span className="label">Your name</span><input className="input" value={name} onChange={e => setName(e.target.value)} autoComplete="name" maxLength={80} /></label>
        <label className="flex gap-2"><input type="checkbox" checked={terms} onChange={e => setTerms(e.target.checked)} required /><span>I accept the <Link href="/privacy" target="_blank" className="underline">terms and privacy policy</Link>.</span></label>
        <label className="flex gap-2"><input type="checkbox" checked={adult} onChange={e => setAdult(e.target.checked)} required />I am 18 or older.</label>
        <label className="flex gap-2"><input type="checkbox" checked={emails} onChange={e => setEmails(e.target.checked)} />Send occasional product updates (optional).</label>
      </div>}
      {error && <p role="alert" className="mt-3 text-sm text-risk-600">{error}</p>}
      <button className="btn-primary mt-5 min-h-12 w-full text-base" disabled={busy}>{busy ? "Opening…" : (who === "family" || who === "planner") && link.trim() ? "Open invitation" : account?.hasPlan && who !== "vendor" ? "Open my plan" : account && who === "family" ? "Go to my account" : role.action}<Icon name="arrow" /></button>
      <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-muted"><Icon name="lock" className="mt-0.5 shrink-0" />The couple controls access to an existing wedding. Your choice here only sets where you start.</p>
    </form>
    <section className="flex min-w-0 flex-col justify-center overflow-hidden rounded-[24px] px-5 py-7 text-center text-ivory transition-colors duration-500 lg:px-10 lg:py-9" style={{backgroundColor:slide.tone}} aria-roledescription="carousel" aria-label="Explore Taiyaari" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="flex items-center justify-between text-xs tracking-[.14em] text-marigold-100 uppercase"><span>Inside Taiyaari</span><span>0{index+1} / 0{slides.length}</span></div>
      <div className="my-auto py-3" aria-live={paused ? "polite" : "off"}>
        <div key={index} className="tour-slide">
          <Stationery slide={slide} />
          <p className="mt-2 text-xs font-semibold tracking-[.16em] text-marigold-100 uppercase">{slide.title}</p>
          <h2 className="mt-3 font-serif text-3xl tracking-tight lg:text-4xl">{slide.headline}</h2>
          <p className="mx-auto mt-3 min-h-24 max-w-sm text-sm leading-relaxed text-ivory/90 sm:text-base">{slide.text}</p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <button className="grid size-10 shrink-0 place-items-center rounded-full border border-white/40" aria-label="Previous slide" onClick={() => show(index-1)}><Icon name="arrow" className="rotate-180" /></button>
        <div className="flex">{slides.map((s, i) => <button aria-label={s.title} title={s.title} aria-current={index === i} key={s.title} onClick={() => show(i)} className="grid h-11 w-6 place-items-center"><span className={cx("h-1.5 rounded-full transition-all", index === i ? "w-5 bg-marigold-100" : "w-1.5 bg-ivory/50")} /></button>)}</div>
        <button className="grid size-10 shrink-0 place-items-center rounded-full border border-white/40" aria-label="Next slide" onClick={() => show(index+1)}><Icon name="arrow" /></button>
      </div>
      <button className="mx-auto min-h-9 px-3 text-xs text-marigold-100 underline underline-offset-4" onClick={() => { setHover(false); setPaused(!paused); }}>{paused ? "Play slideshow" : "Pause slideshow"}</button>
    </section>
  </main>;
}
