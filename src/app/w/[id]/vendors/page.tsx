import { notFound as denied } from "next/navigation";
import { redirect } from "next/navigation";
import { pageCtx } from "@/server/page";
import { weddingState } from "@/server/services";

export const dynamic = "force-dynamic";

export default async function VendorsIndex({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await pageCtx(id);
  if (!(await pageCtx(id)).allow("vendors.view") && (await pageCtx(id)).viewer.role !== "admin") denied();
  const s = weddingState(id);
  redirect(`/w/${id}/vendors/${s.progress.pending[0] ?? s.progress.applicable[0] ?? "venue"}`);
}
