import { inPortal, portalActions } from "@/domain/portals";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountActions } from "@/components/account/AccountPanels";
import { PhoneSignIn } from "@/components/account/PhoneSignIn";
import { PublicFooter, PublicHeader } from "@/components/shell/PublicHeader";
import { ROLE_LABEL, roleOf } from "@/domain/permissions";
import { cityLabel } from "@/domain/config";
import { fmtDate } from "@/lib/format";
import { authConfig, currentUser } from "@/server/auth";
import { loadDB, readDB } from "@/server/store";

export const dynamic = "force-dynamic";

/** Account screen (Part B §17.3): profile, sign-in methods, my weddings, sessions, data. */
export default async function AccountPage({ searchParams }: { searchParams: Promise<{ family?: string }> }) {
  const { family } = await searchParams;
  await loadDB();
  const user = await currentUser();
  if (!user) redirect("/signin?next=/account");
  const db = readDB();
  const cfg = authConfig();
  const username = db.passwords?.find(p => p.userId === user.id)?.username;
  const role = user.roleType;
  const actions = role && portalActions(role);
  const weddings = user.memberships
    .map((m) => ({ m, w: db.weddings.find((x) => x.id === m.weddingId), c: db.contacts.find((x) => x.id === m.contactId && x.weddingId === m.weddingId) }))
    .filter(({ m, w, c }) => w && (m.kind === "owner" || c) && (!role || inPortal(role, m.kind === "owner" ? "owner" : roleOf(c!))));
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-3xl space-y-10 px-4 py-12">
        <header>
          <h1 className="font-serif text-4xl">{user.name ? `Hello, ${user.name.split(" ")[0]}` : "Your account"}</h1>
          <p className="mt-1 text-muted">{[username, user.phone, user.email].filter(Boolean).join(" · ")}</p>
        </header>
        {family && actions?.joinPlan && !weddings.length && <p className="rounded-[6px] bg-info-100 px-3 py-2 text-sm text-info-600">To join a family's plan, open the personal invite link the couple sent you while signed in. It will appear here.</p>}
        {actions?.vendorApplication && (
          <Link className="btn-secondary" href="/vendor/onboarding">My vendor application</Link>
        )}
        {!actions?.vendorApplication && <section>
          <div className="flex items-baseline justify-between"><h2 className="font-serif text-2xl">My weddings</h2>{actions?.createPlan && <Link className="btn-secondary min-h-9" href="/onboarding/new">Create new</Link>}</div>
          <ul className="mt-3 divide-y divide-rule border-y border-rule">
            {weddings.map(({ m, w, c }) => (
              <li key={m.weddingId}>
                <Link href={m.kind !== "owner" || w!.onboardingStep >= 10 ? `/w/${w!.id}` : `/onboarding/${w!.id}?step=${w!.onboardingStep}`} className="flex flex-wrap items-baseline gap-3 py-3 hover:bg-rule/40">
                  <span className="font-serif text-lg">{w!.coupleNames.bride} &amp; {w!.coupleNames.groom}</span>
                  <span className="text-sm text-muted">{cityLabel(w!.weddingCity)} · {w!.mainDate ? fmtDate(w!.mainDate) : "date not set"} · {m.kind === "owner" ? "Couple" : c ? ROLE_LABEL[roleOf(c)] : "Member"}{m.kind === "owner" && w!.onboardingStep < 10 ? ` · setup step ${w!.onboardingStep} of 9` : ""}</span>
                </Link>
              </li>
            ))}
            {!weddings.length && <li className="py-3 text-sm text-muted">No weddings in this portal yet.</li>}
          </ul>
        </section>}
        <section className="grid gap-8 md:grid-cols-2">
          <div>
            <h2 className="font-serif text-2xl">Ways to sign in</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {username && <li>Username · {username}</li>}
              <li>Phone: {user.phone ?? <span className="text-muted">not added</span>}</li>
              <li>Google: {user.googleSub ? user.email ?? "linked" : <span className="text-muted">not linked</span>}</li>
            </ul>
            {!user.phone && cfg.phone && <div className="mt-4"><PhoneSignIn enabled={cfg.phone} label="Add my phone" next="/account" /></div>}
            {!user.googleSub && cfg.google && <a className="btn-secondary mt-4" href="/api/auth/google/start?next=/account">Link Google</a>}
          </div>
          <AccountActions name={user.name ?? ""} productEmails={!!user.productEmails} />
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
