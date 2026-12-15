import { notFound, redirect } from "next/navigation";
import { getWedding, NotFound } from "@/server/services";
import { WorkspaceNav } from "@/components/WorkspaceNav";
import { AssistantPanel } from "@/components/AssistantPanel";
import { session } from "@/lib/session";
import { cityLabel } from "@/domain/config";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  let bundle;
  try {
    bundle = getWedding(id);
  } catch (e) {
    if (e instanceof NotFound) notFound();
    throw e;
  }
  const w = bundle.wedding;
  if (w.onboardingStep < 10) redirect(`/onboarding/${id}?step=${w.onboardingStep}`);
  const { t } = await session();
  const labels = { home: t("nav.home"), events: t("nav.events"), vendors: t("nav.vendors"), budget: t("nav.budget"), guests: t("nav.guests"), checklist: t("nav.checklist") };
  return (
    <div className="mx-auto flex max-w-7xl gap-6 px-4 pb-24 pt-4 md:pb-10">
      <WorkspaceNav id={id} labels={labels} title={`${w.coupleNames.bride} & ${w.coupleNames.groom}`} sub={`${cityLabel(w.weddingCity)} · ${fmtDate(w.mainDate)}`} />
      <main className="min-w-0 flex-1">{children}</main>
      <AssistantPanel weddingId={id} />
    </div>
  );
}
