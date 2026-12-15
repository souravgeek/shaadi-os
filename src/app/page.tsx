import Link from "next/link";
import { listWeddings, weddingState } from "@/server/services";
import { TRADITIONS, cityLabel } from "@/domain/config";
import { fmtDate } from "@/lib/format";
import { ProgressRing } from "@/components/ui";

export const dynamic = "force-dynamic";

export default function Home() {
  const weddings = listWeddings();
  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 pt-10 sm:pt-16">
      <section className="max-w-2xl">
        <p className="text-sm font-medium uppercase tracking-widest text-maroon-600">For busy couples</p>
        <h1 className="mt-2 font-serif text-4xl font-semibold leading-tight sm:text-5xl">
          Plan your wedding in one place, without forgetting anything.
        </h1>
        <p className="mt-4 text-lg text-muted">
          Tell us your tradition, budget and dates. We build your events and checklist, find verified vendors who call
          you back, track every rupee, and call your guests for RSVPs.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/onboarding/new" className="btn-primary px-5 py-3 text-base">
            Start planning
          </Link>
          <Link href="/vendor" className="btn-secondary px-5 py-3 text-base">
            I&apos;m a vendor
          </Link>
        </div>
      </section>

      <section className="mt-14">
        <h2 className="font-serif text-xl font-semibold">Weddings in this demo</h2>
        <p className="text-sm text-muted">Two seeded weddings at different stages, plus any you create.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {weddings.map((w) => {
            const done = w.onboardingStep >= 10;
            const s = done ? weddingState(w.id) : undefined;
            const tradition = w.communityIds
              .map((c) => TRADITIONS.flatMap((t) => t.communities).find((x) => x.id === c)?.label)
              .filter(Boolean)
              .join(" + ") || w.traditionIds.map((t) => TRADITIONS.find((x) => x.id === t)?.label).join(" + ");
            return (
              <Link key={w.id} href={done ? `/w/${w.id}` : `/onboarding/${w.id}?step=${w.onboardingStep}`} className="card flex items-center gap-4 transition hover:border-maroon-500">
                {s ? <ProgressRing pct={s.progress.pct} size={72} /> : <div className="grid h-[72px] w-[72px] place-items-center rounded-full bg-marigold-100 text-xs text-warn-600">Step {w.onboardingStep}/9</div>}
                <div className="min-w-0">
                  <div className="font-serif text-lg font-semibold">
                    {w.coupleNames.bride} &amp; {w.coupleNames.groom}
                  </div>
                  <div className="truncate text-sm text-muted">
                    {tradition} · {cityLabel(w.weddingCity)}
                  </div>
                  <div className="text-sm text-muted">
                    {fmtDate(w.mainDate)}
                    {s?.daysToGo !== undefined && ` · ${s.daysToGo} days to go`}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="mt-14 grid gap-4 sm:grid-cols-3">
        {[
          ["Done, next, at risk", "Every screen tells you what's finished, what to do next, and what could go wrong."],
          ["Vendors call you", "Share your contact with verified vendors. They get your budget, date and guest count, and must call back within 24 hours."],
          ["Money stays safe", "Pay vendors through the platform. Funds are held until each milestone is delivered."],
        ].map(([t, d]) => (
          <div key={t} className="card">
            <h3 className="font-serif font-semibold">{t}</h3>
            <p className="mt-1 text-sm text-muted">{d}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
