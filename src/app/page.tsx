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
import { loadDB, sampleForRender, StoreUnavailable } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function Landing() {
  const keys = await readKeys();
  const personal = Object.keys(keys).length > 0 || await hasSessionCookie();
  let unavailable = false;
  const db = personal ? await loadDB().catch(error => {
    if (!(error instanceof StoreUnavailable)) throw error;
    unavailable = true;
    return sampleForRender();
  }) : sampleForRender();
  const user = unavailable ? null : await currentUser();
  const mine = db.weddings.filter((w) => !w.isDemo && (keys[w.id] || user?.memberships.some((m) => m.weddingId === w.id)));
  const demo = db.weddings.find((w) => w.id === "wed_demo_hindu");
  const demoEvents = demo ? db.events.filter((e) => e.weddingId === demo.id && e.enabled).sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`)) : [];
  const days = demo?.mainDate ? daysBetween(today(), demo.mainDate) : undefined;
  const label = (w: (typeof db.weddings)[number]) => w.communityIds.map((c) => TRADITIONS.flatMap((t) => t.communities).find((x) => x.id === c)?.label).filter(Boolean).join(" + ") || w.traditionIds.map((t) => TRADITIONS.find((x) => x.id === t)?.label).join(" + ");
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-6xl px-4">
        {unavailable && <p role="status" className="mt-4 rounded-lg bg-paper p-4">We couldn’t load your saved weddings. <a href="/" className="underline">Try again</a></p>}
        <section className="grid gap-12 py-14 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:py-20">
          <div>
            <p className="font-deva text-lg text-maroon-700">{BRAND.hindiTagline}</p>
            <h1 className="mt-3 font-serif text-5xl leading-[1.05] tracking-tight sm:text-6xl">{BRAND.heroLine}</h1>
            <p className="mt-4 font-serif text-xl">260 guests, five events, one family WhatsApp group. Here is the plan instead.</p>
            <p className="mt-4 max-w-xl text-lg text-muted">
              Tell us your tradition, city and budget. You get your events with times, a checklist worked back from the date, a budget with who pays what, guest lists with RSVPs, rooms and menus that count themselves. The whole family plans in one place, each with their own part.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/onboarding/new" className="btn-primary min-h-12 px-6 text-base">Start planning</Link>
              <Link href="/w/wed_demo_hindu" className="btn-secondary min-h-12 px-6 text-base">See a sample wedding</Link>
            </div>
            <p className="mt-4 text-sm text-muted">{BRAND.tagline} Free while we're in beta. No sign-up needed to look around.</p>
          </div>
          {demo && (
            <div className="rounded-[18px] border border-line bg-paper p-6">
              <div className="flex items-baseline justify-between">
                <div>
                  <div className="font-serif text-2xl">{demo.coupleNames.bride} &amp; {demo.coupleNames.groom}</div>
                  <div className="text-sm text-muted">{label(demo)} · {cityLabel(demo.weddingCity)} · sample wedding</div>
                </div>
                {days !== undefined && <div className="text-right"><div className="font-serif text-4xl tnum">{days}</div><div className="text-xs text-muted">days to go</div></div>}
              </div>
              <ol className="relative mt-5 ml-1.5 border-l border-line pl-5">
                {demoEvents.map((e) => (
                  <li key={e.id} className="relative pb-4 text-sm">
                    <span className="absolute -left-[26px] top-1 h-3 w-3 rounded-full border-2 border-paper" style={{ background: eventColor(e.templateKey) }} />
                    <span className="font-medium">{e.name}</span> <span className="text-muted">· {fmtDay(e.date)}{e.startTime ? `, ${e.startTime}` : ""}</span>
                  </li>
                ))}
              </ol>
              <Link href="/w/wed_demo_hindu" className="mt-2 inline-flex items-center gap-1 text-sm text-maroon-700">Open their plan <Icon name="arrow" size={14} /></Link>
            </div>
          )}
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
