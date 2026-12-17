import Link from "next/link";
import { selectedPortal } from "@/server/portal";
import { portalActions, portals } from "@/domain/portals";
import { notFound, redirect } from "next/navigation";
import { Wizard } from "@/components/onboarding/Wizard";
import { PublicHeader } from "@/components/shell/PublicHeader";
import { allows } from "@/domain/permissions";
import { pageViewer } from "@/server/access";
import { configBundle, getWedding } from "@/server/services";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ step?: string }> }) {
  const { id } = await params;
  const { step } = await searchParams;
  const config = configBundle();
  if (id === "new") {
    const role = await selectedPortal();
    if (role && !portalActions(role).createPlan) redirect(portals[role]);
    return (<><PublicHeader context="setup" /><Wizard key={id} config={config} initialStep={1} /></>);
  }
  const { wedding, viewer } = await pageViewer(id);
  if (!wedding) notFound();
  if (!viewer || viewer.readOnly || !allows(viewer, "settings"))
    return (<><PublicHeader context="restricted" /><main className="mx-auto max-w-lg px-4 py-20 text-center"><h1 className="font-serif text-3xl">Only the couple can change the setup</h1><p className="mt-2 text-muted">You can still see the plan.</p><Link className="btn-secondary mt-6" href={`/w/${id}`}>Open the plan</Link></main></>);
  const bundle = getWedding(id);
  const { ownerKeyHash: _o, ...w } = bundle.wedding;
  return (<><PublicHeader context="setup" /><Wizard key={id} config={config} bundle={{ ...bundle, wedding: w }} initialStep={Math.min(Number(step) || bundle.wedding.onboardingStep || 1, bundle.wedding.onboardingStep >= 10 ? 9 : bundle.wedding.onboardingStep)} /></>);
}
