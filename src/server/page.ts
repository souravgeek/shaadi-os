import { cache } from "react";
import { notFound } from "next/navigation";
import { allows, type Capability } from "@/domain/permissions";
import { pageViewer } from "./access";

/** Per-request workspace context for server pages: data loaded once, viewer resolved once. */
export const workspace = cache(async (id: string) => {
  const { wedding, viewer, offline } = await pageViewer(id);
  if (!wedding) notFound();
  return { wedding, viewer, offline };
});

/** Use in pages: guarantees access (the layout already showed the "private" screen otherwise). */
export async function pageCtx(id: string) {
  const { wedding, viewer } = await workspace(id);
  if (!viewer) notFound();
  const allow = (cap: Capability) => !viewer.readOnly && allows(viewer, cap);
  return { wedding, viewer, allow };
}
