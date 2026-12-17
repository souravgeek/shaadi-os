import { notFound } from "next/navigation";
import { readDB } from "@/server/store";
import { CAP_LABELS, ROLE_LABEL, roleOf, grantsFor } from "@/domain/permissions";
import { MembersPanel } from "@/components/settings/MembersPanel";
import { pageCtx } from "@/server/page";
import { getWedding } from "@/server/services";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { wedding, allow } = await pageCtx(id);
  if (!allow("settings")) notFound();
  const { contacts, routing } = getWedding(id);
  const policy = readDB().rolePolicy;
  const labels = (role: Parameters<typeof grantsFor>[0]) => grantsFor(role, policy).map(cap => CAP_LABELS[cap]);
  return (
    <div className="space-y-8">
      <header className="border-b border-rule pb-4">
        <h1 className="font-serif text-3xl">Family and settings</h1>
        <p className="mt-1 text-sm text-muted">Who is in this plan, what each person can do, and your data.</p>
      </header>
      <MembersPanel
        roleHelp={{ owner: labels("owner"), family: labels("family"), coordinator: labels("coordinator"), primary_contact: labels("primary_contact") }}
        weddingId={id}
        isDemo={!!wedding.isDemo}
        members={contacts.map(({ inviteKeyHash, ...c }) => ({ ...c, role: roleOf(c), roleLabel: ROLE_LABEL[roleOf(c)], invited: !!inviteKeyHash }))}
        routing={routing}
      />
    </div>
  );
}
