import { notFound } from "next/navigation";
import { CommunicationHub } from "@/components/communications/CommunicationHub";
import { getBrief, getHub } from "@/server/communications";
import { pageCtx } from "@/server/page";

export default async function CommunicationsPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { allow } = await pageCtx(id);
  if (!allow("guests.campaign")) notFound();
  const { tab } = await searchParams;
  return <CommunicationHub key={id} data={getBrief(id)} initial={getHub(id)} initialTab={tab} />;
}
