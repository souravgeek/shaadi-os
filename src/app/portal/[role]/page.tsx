import { testAccount } from "@/server/testAccounts";
import Link from "next/link";
import { selectedPortal } from "@/server/portal";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/Icon";
import { JoinWedding } from "@/components/onboarding/JoinWedding";
import { Wordmark } from "@/components/shell/PublicHeader";
import { ROLE_LABEL, visibleSections } from "@/domain/permissions";
import { inPortal, portalActions, portals } from "@/domain/portals";
import { fmtDate } from "@/lib/format";
import { readKeys, viewerFor } from "@/server/access";
import { currentUser, hasSessionCookie } from "@/server/auth";
import { loadDB } from "@/server/store";

const copy = {
  couple: ["Couple portal", "Your wedding plans", "Pick up where you left off, or start with your traditions, dates and budget.", "heart", "#701f37"],
  family: ["Family portal", "Weddings you’re part of", "Join the couple’s plan to see your tasks, guest lists and celebration details.", "users", "#29574c"],
  planner: ["Planner portal", "Your wedding calendar", "Manage celebrations you created and weddings where you’re the coordinator.", "clipboard", "#4a365f"],
} as const;

async function accessiblePlans(role: keyof typeof copy) {
  const test = await testAccount();
  const keys = await readKeys();
  if (!test && !Object.keys(keys).length && !(await hasSessionCookie())) return [];
  const db = await loadDB();
  const user = await currentUser();
  const ids = new Set([...Object.keys(keys), ...(user?.memberships.map(m => m.weddingId) ?? [])]);
  const plans = [];
  for (const w of db.weddings) {
    if (test ? !w.isDemo : w.isDemo || !ids.has(w.id)) continue;
    const viewer = await viewerFor(w, db.contacts.filter(c => c.weddingId === w.id));
    if (!viewer || viewer.role === "system" || viewer.role === "admin" || viewer.role === "vendor" || !inPortal(role, viewer.role)) continue;
    const setup = viewer.role === "owner" && w.onboardingStep < 10;
    const sections = visibleSections(viewer.role, viewer.permissions);
    plans.push({ id: w.id, name: [w.coupleNames.bride, w.coupleNames.groom].filter(Boolean).join(" & ") || "Wedding plan",
      date: w.mainDate, role: viewer.role, setup, step: w.onboardingStep, sections });
  }
  return plans.sort((a,b) => (a.date || "9999").localeCompare(b.date || "9999"));
}

export default async function Portal({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (role !== "couple" && role !== "family" && role !== "planner") notFound();
  const selected = await selectedPortal();
  if (selected && selected !== role) redirect("/");
  const actions = portalActions(role);
  const [label, title, subtitle, icon, color] = copy[role];
  const plans = await accessiblePlans(role);
  const test = await testAccount();
  const signedIn = await currentUser();
  return <div className="mx-auto max-w-5xl px-4 pb-16">
    <header className="flex items-center justify-between gap-2 py-6 text-sm">
      <Wordmark />{!test && <nav className="flex gap-3"><Link href="/">Switch role</Link>
        <Link className="text-maroon-700" href={signedIn ? "/account" : "/signin?next=" + portals[role]}>{signedIn ? "Account" : "Sign in"}</Link>
      </nav>}
    </header>
    <main className="motion-enter">
      <section className="relative isolate overflow-hidden rounded-3xl p-6 text-ivory sm:p-10" style={{backgroundColor: color}}>
        <Icon name="flower" size={290} className="pointer-events-none absolute -right-16 -bottom-20 -z-10 rotate-12 opacity-10" />
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-marigold-100"><Icon name={icon} />{label}</p>
        <h1 className="mt-5 font-serif text-4xl sm:text-5xl">{title}</h1>
        <p className="mt-3 max-w-lg text-ivory/90">{subtitle}</p>
        {!test && actions.createPlan && <Link href="/onboarding/new" className="btn-secondary mt-6"><Icon name="plus" />{role === "planner" ? "Create a client plan" : "Start a wedding plan"}</Link>}
      </section>
      <div className="mt-6 grid items-start gap-6 md:grid-cols-2">
        {!test && actions.joinPlan && <div className={plans.length ? "md:order-last" : ""}><JoinWedding /></div>}
        {plans.length > 0 && <section className="min-w-0 space-y-4">
          {plans.map(plan => <article key={plan.id} className="rounded-2xl border border-line bg-paper p-5">
            <p className="text-sm text-muted">{plan.role === "owner" ? "Plan owner" : ROLE_LABEL[plan.role]} · {plan.date ? fmtDate(plan.date) : "Date to be decided"}</p>
            <h2 className="mt-2 font-serif text-2xl [overflow-wrap:anywhere]">{plan.name}</h2>
            <Link href={plan.setup ? "/onboarding/" + plan.id : "/w/" + plan.id} className="btn-primary mt-4">{plan.setup ? "Resume setup · Step " + plan.step : "Open wedding"} <Icon name="arrow" /></Link>
            {!plan.setup && <div className="mt-4 flex flex-wrap gap-3 text-sm text-maroon-700">
              {(["checklist","guests","events","budget"] as const).filter(s => plan.sections.includes(s)).map(s =>
                <Link className="capitalize hover:underline" key={s} href={`/w/${plan.id}/${s}`}>{s}</Link>)}
            </div>}
          </article>)}
        </section>}
        {!test && (role === "couple" || !plans.length) && <section className="rounded-2xl border border-line bg-paper p-6">
          <Icon name="book" className="text-maroon-700" />
          <h2 className="mt-3 font-serif text-2xl">{role === "couple" ? "See a sample wedding" : "How access works"}</h2>
          <p className="mt-2 text-sm text-muted">{role === "couple" ? "Explore a complete wedding with sample events, menus and a guest list." : "Weddings you join appear here on this device. Use your personal invitation link again to join on a different device."}</p>
          <Link className="mt-4 inline-flex items-center gap-2 text-sm text-maroon-700" href={role === "couple" ? "/w/wed_demo_hindu" : "/guide"}>{role === "couple" ? "Explore the sample" : "Read the guide"} <Icon name="arrow" /></Link>
        </section>}
      </div>
    </main>
  </div>;
}
