import { redirect } from "next/navigation";
import { weddingState } from "@/server/services";

export const dynamic = "force-dynamic";

export default async function VendorsIndex({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = weddingState(id);
  redirect(`/w/${id}/vendors/${s.progress.pending[0] ?? "venue"}`);
}
