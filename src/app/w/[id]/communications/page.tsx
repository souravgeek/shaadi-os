import { notFound } from "next/navigation";
import { CommunicationHub } from "@/components/communications/CommunicationHub";
import { getBrief, getHub } from "@/server/communications";
import { pageCtx } from "@/server/page";

export default async function CommunicationsPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { allow, viewer } = await pageCtx(id);
  if (!allow("guests.campaign")) notFound();
  const { tab } = await searchParams;
  const data = getBrief(id);
  if (!allow("budget.view")) data.payments = [];
  if (!allow("tasks.all")) for (const p of data.planners) {
    if (p.planner && p.id !== viewer.contactId) p.planner.tasks = [];
  }
  return <CommunicationHub key={id} data={data} initial={getHub(id)} initialTab={tab} />;
}
