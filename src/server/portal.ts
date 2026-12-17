import { cookies } from "next/headers";
import { portals, type PortalRole } from "@/domain/portals";
import { currentUser } from "./auth";

// Anonymous visitors can switch portals. This cookie never grants membership.
export async function selectedPortal(): Promise<PortalRole | undefined> {
  const saved = (await currentUser())?.roleType ?? (await cookies()).get("portal")?.value;
  return saved && Object.hasOwn(portals, saved) ? saved as PortalRole : undefined;
}
