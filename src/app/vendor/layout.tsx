import { redirect } from "next/navigation";
import { portalActions } from "@/domain/portals";
import { selectedPortal } from "@/server/portal";

export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  const role = await selectedPortal();
  if (role && !portalActions(role).vendorApplication) redirect("/");
  return children;
}
