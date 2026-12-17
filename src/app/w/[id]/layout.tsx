import Link from "next/link";
import { redirect } from "next/navigation";
import { can, ROLE_LABEL, roleOf, visibleSections } from "@/domain/permissions";
import { daysBetween, today } from "@/domain/dates";
import { AssistantPanel } from "@/components/AssistantPanel";
import { DemoPanel } from "@/components/shell/DemoPanel";
import { TopBar } from "@/components/shell/TopBar";
import { WorkspaceShell } from "@/components/shell/WorkspaceShell";
import { PublicHeader } from "@/components/shell/PublicHeader";
import { session } from "@/lib/session";
import { workspace } from "@/server/page";
import { audit, mutate, readDB, transaction } from "@/server/store";
import { currentUser } from "@/server/auth";

export const dynamic = "force-dynamic";

const NAV_KEYS = ["nav.home", "nav.events", "nav.vendors", "nav.guests", "nav.cards", "nav.stay", "nav.menu", "nav.budget", "nav.checklist", "nav.documents", "nav.dayof", "nav.settings", "nav.more", "nav.group.plan", "nav.group.people", "nav.group.run"] as const;

export default async function WorkspaceLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { wedding: w, viewer } = await workspace(id);
  const { t, lang, present, clock } = await session();
  if (!viewer) {
    return (
      <>
        <PublicHeader />
        <main className="mx-auto max-w-lg px-4 py-20 text-center">
          <h1 className="font-serif text-3xl">This wedding is private</h1>
          <p className="mt-3 text-muted">Only the couple and family members they invite can open it. If it's yours, sign in with the phone or Google account you used. If you're family, ask them for your personal invite link.</p>
          <div className="mt-6 flex justify-center gap-2"><Link href={`/signin?next=/w/${id}`} className="btn-primary">Sign in</Link><Link href="/" className="btn-secondary">Home page</Link></div>
        </main>
      </>
    );
  }
  if (w.onboardingStep < 10) {
    if (can(viewer.role, "settings")) redirect(`/onboarding/${id}?step=${w.onboardingStep}`);
  }
  if (viewer.via === "admin") await transaction(() => mutate((db) => audit(db, { weddingId: id, actor: `admin:${viewer.name}`, action: "view", entity: "wedding", entityId: id })));
  const contacts = readDB().contacts.filter((c) => c.weddingId === id);
  const user = await currentUser();
  const people = contacts.map((c) => ({ id: c.id, name: c.name, relation: c.relation, role: roleOf(c), roleLabel: ROLE_LABEL[roleOf(c)] }));
  const labels = Object.fromEntries(NAV_KEYS.map((k) => [k, t(k as never)]));
  const daysToGo = w.mainDate ? daysBetween(today(), w.mainDate) : undefined;
  return (
    <div className={present ? "text-[17px]" : undefined}>
      <WorkspaceShell
        id={id}
        sections={visibleSections(viewer.role)}
        labels={labels}
        canSettings={!viewer.readOnly && can(viewer.role, "settings")}
        top={<TopBar account={user ? (user.name ?? "Account") : null} id={id} couple={`${w.coupleNames.bride} & ${w.coupleNames.groom}`} isDemo={!!w.isDemo} daysToGo={daysToGo} lang={lang} readOnly={viewer.readOnly} people={people} viewer={{ name: viewer.name, relation: viewer.relation, roleLabel: ROLE_LABEL[viewer.role] ?? viewer.role, contactId: viewer.contactId, isOwnerView: viewer.via === "owner" }} />}
      >
        {children}
      </WorkspaceShell>
      {!viewer.readOnly && <AssistantPanel weddingId={id} />}
      {w.isDemo && <DemoPanel weddingId={id} daysToGo={daysToGo} clock={clock} present={present} />}
    </div>
  );
}
