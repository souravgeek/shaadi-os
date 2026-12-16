import Link from "next/link";
import { notFound } from "next/navigation";
import { Wizard } from "@/components/onboarding/Wizard";
import { PublicHeader } from "@/components/shell/PublicHeader";
import { can } from "@/domain/permissions";
import { resolveEvents } from "@/domain/templates";
import { pageViewer } from "@/server/access";
import { configBundle, getWedding } from "@/server/services";
import { loadDB } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ step?: string }> }) {
  const { id } = await params;
  const { step } = await searchParams;
  const config = configBundle();
  if (id === "new") {
    await loadDB();
    return (<><PublicHeader /><Wizard config={config} initialStep={1} /></>);
  }
  const { wedding, viewer } = await pageViewer(id);
  if (!wedding) notFound();
  if (!viewer || viewer.readOnly || !can(viewer.role, "settings"))
    return (<><PublicHeader /><main className="mx-auto max-w-lg px-4 py-20 text-center"><h1 className="font-serif text-3xl">Only the couple can change the setup</h1><p className="mt-2 text-muted">You can still see the plan.</p><Link className="btn-secondary mt-6" href={`/w/${id}`}>Open the plan</Link></main></>);
  const bundle = getWedding(id);
  const { ownerKeyHash: _o, ...w } = bundle.wedding;
  const templateEvents = resolveEvents(bundle.wedding.traditionIds, bundle.wedding.communityIds);
  return (<><PublicHeader /><Wizard config={config} bundle={{ ...bundle, wedding: w }} templateEvents={templateEvents} initialStep={Math.min(Number(step) || bundle.wedding.onboardingStep || 1, bundle.wedding.onboardingStep >= 10 ? 9 : bundle.wedding.onboardingStep)} /></>);
}
