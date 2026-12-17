import Link from "next/link";
import { cityLabel, TRADITIONS } from "@/domain/config";
import { daysBetween, today } from "@/domain/dates";
import { Icon } from "@/components/Icon";
import { PublicFooter, PublicHeader } from "@/components/shell/PublicHeader";
import { eventColor } from "@/lib/eventColor";
import { BRAND } from "@/lib/brand";
import { fmtDay } from "@/lib/format";
import { readKeys } from "@/server/access";
import { currentUser, hasSessionCookie } from "@/server/auth";
import { sampleSchedules } from "@/server/seed/demo";
import { WeddingPreview } from "@/components/WeddingPreview";
import { loadDB, StoreUnavailable } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function Landing() {
  const keys = await readKeys();
  const personal = Object.keys(keys).length > 0 || await hasSessionCookie();
  let unavailable = false;
  const db = personal ? await loadDB().catch(error => {
    if (!(error instanceof StoreUnavailable)) throw error;
    unavailable = true;
    return sampleSchedules();
  }) : sampleSchedules();
  const user = unavailable ? null : await currentUser();
  const mine = db.weddings.filter((w) => !w.isDemo && (keys[w.id] || user?.memberships.some((m) => m.weddingId === w.id)));
  const label = (w: (typeof db.weddings)[number]) => w.communityIds.map((c) => TRADITIONS.flatMap((t) => t.communities).find((x) => x.id === c)?.label).filter(Boolean).join(" + ") || w.traditionIds.map((t) => TRADITIONS.find((x) => x.id === t)?.label).join(" + ");
  const samples = db.weddings.filter(w => w.isDemo).map(w => ({
    id: w.id,
    couple: [w.coupleNames.bride, w.coupleNames.groom].join(" & "),
    location: [label(w), cityLabel(w.weddingCity)].filter(Boolean).join(" · "),
    days: w.mainDate ? daysBetween(today(), w.mainDate) : undefined,
    events: db.events.filter(e => e.weddingId === w.id && e.enabled)
      .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
      .map(e => ({
        name: e.name, color: eventColor(e.templateKey),
        when: [fmtDay(e.date), e.startTime].filter(Boolean).join(" · "),
        details: [`${e.guestsBride + e.guestsGroom} guests`, e.venueName, e.dressCode].filter(Boolean).join(" · "),
      })),
  }));
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-6xl px-4">
        {unavailable && <p role="status" className="mt-4 rounded-lg bg-paper p-4">We couldn’t load your saved weddings. <a href="/" className="underline">Try again</a></p>}
        <section className="landing-hero grid items-start gap-9 py-10 sm:py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-20">
          <div className="hero-copy lg:pt-5">
            <p className="flex items-center gap-3 font-deva text-lg text-maroon-700"><Icon name="flower" size={22} />{BRAND.hindiTagline}</p>
            <h1 className="mt-5 text-balance font-serif text-[clamp(2.9rem,6vw,5rem)] leading-[1.04] tracking-tight">{BRAND.heroLine}</h1>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-muted">From the first guest list to the last dance, plan your events, budget, vendors and rooms together with your family.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/onboarding/new" className="btn-primary min-h-12 px-5 text-base">Start planning <Icon name="arrow" /></Link>
              <Link href="/w/wed_demo_hindu" className="btn-secondary min-h-12 px-5 text-base">See a sample wedding</Link>
            </div>
            <p className="mt-4 text-sm text-muted">Free during beta. Explore without signing up.</p>
          </div>
          {samples.length > 0 && <WeddingPreview samples={samples} />}
        </section>

        {mine.length > 0 && (
          <section className="border-t border-rule py-10">
            <h2 className="font-serif text-2xl">{user ? "Your weddings" : "Your weddings on this device"}</h2>
            <ul className="mt-4 divide-y divide-rule">
              {mine.map((w) => (
                <li key={w.id}>
                  <Link href={w.onboardingStep >= 10 ? `/w/${w.id}` : `/onboarding/${w.id}?step=${w.onboardingStep}`} className="flex flex-wrap items-baseline gap-3 py-3 hover:bg-rule/40">
                    <span className="font-serif text-lg">{w.coupleNames.bride} &amp; {w.coupleNames.groom}</span>
                    <span className="text-sm text-muted">{label(w)} · {cityLabel(w.weddingCity)} · {w.mainDate ? fmtDay(w.mainDate) : "date not set"}{w.onboardingStep < 10 ? ` · setup step ${w.onboardingStep} of 9` : ""}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="grid gap-10 border-t border-rule py-14 md:grid-cols-3">
          <div>
            <h2 className="font-serif text-2xl">Made for a family, not just a couple</h2>
            <p className="mt-2 text-muted">Parents pay, an elder approves, a cousin handles transport. Each person gets their own view: the bride's father approves payments up to a limit, the groom's brother adds his 40 guests, a friend coordinates without touching money.</p>
          </div>
          <div>
            <h2 className="font-serif text-2xl">Numbers that count themselves</h2>
            <p className="mt-2 text-muted">Plates per event come from RSVPs. Rooms per night come from who's travelling. Switching an event off shows exactly how many meals, vendors and rupees it removes. Nothing is typed twice.</p>
          </div>
          <div>
            <h2 className="font-serif text-2xl">Honest about money and vendors</h2>
            <p className="mt-2 text-muted">Payments on the platform are in test mode today: you can try the full flow, but no real money moves. Log the real cash and UPI payments you make. Vendor search shows real businesses near your venue's pincode, with "ask for a quote" instead of made-up prices.</p>
          </div>
        </section>

        <section className="border-t border-rule py-14">
          <h2 className="font-serif text-3xl">How it works</h2>
          <ol className="mt-6 grid gap-6 sm:grid-cols-5">
            {[
              ["Answer nine short questions", "Tradition, cities, dates, budget and who pays, events, family."],
              ["Get your plan", "Events with times, a dated checklist, budget split, menus and room estimates."],
              ["Bring the family in", "Personal links, each with the right permissions and their own tasks."],
              ["Find and book vendors", "Search near your pincode, shortlist, log calls and quotes."],
              ["Run the day", "A run-of-show where a 40-minute delay moves everything after it."],
            ].map(([t, d], i) => (
              <li key={t}>
                <div className="font-serif text-3xl text-muted">{i + 1}</div>
                <div className="mt-1 font-medium">{t}</div>
                <p className="mt-1 text-sm text-muted">{d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-8 text-sm text-muted">Hindu and Muslim weddings have full templates, with regional variants (Punjabi, Bengali, Tamil, Telugu, Marathi, Gujarati, Marwari; Hyderabadi, Bohra, Kashmiri and more). Other traditions use a general template; <Link href="/ideas" className="underline">ask for yours</Link>.</p>
        </section>

        <section className="border-t border-rule py-10">
          <h2 className="font-serif text-2xl">Two sample weddings to explore</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {db.weddings.filter((w) => w.isDemo).map((w) => (
              <Link key={w.id} href={`/w/${w.id}`} className="card hover:border-ink/40">
                <div className="font-serif text-xl">{w.coupleNames.bride} &amp; {w.coupleNames.groom}</div>
                <div className="text-sm text-muted">{label(w)} · {cityLabel(w.weddingCity)} · {w.mainDate ? `${daysBetween(today(), w.mainDate)} days to go` : ""}</div>
                <p className="mt-2 text-sm text-muted">Shared sample data, reset every week. Use the Demo panel inside to switch family members, simulate vendor replies and RSVPs, or jump in time.</p>
              </Link>
            ))}
          </div>
          <p className="mt-3 text-sm"><Link href="/guide#demos" className="text-maroon-700 underline">Guided walkthroughs for both</Link></p>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
