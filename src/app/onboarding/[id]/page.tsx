import { notFound } from "next/navigation";
import { Wizard } from "@/components/onboarding/Wizard";
import { configBundle, getWedding, NotFound } from "@/server/services";
import { resolveEvents } from "@/domain/templates";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ step?: string }> }) {
  const { id } = await params;
  const { step } = await searchParams;
  const config = configBundle();
  if (id === "new") return <Wizard config={config} initialStep={1} />;
  try {
    const bundle = getWedding(id);
    const templateEvents = resolveEvents(bundle.wedding.traditionIds, bundle.wedding.communityIds);
    return <Wizard config={config} bundle={bundle} templateEvents={templateEvents} initialStep={Number(step) || bundle.wedding.onboardingStep || 1} />;
  } catch (e) {
    if (e instanceof NotFound) notFound();
    throw e;
  }
}
