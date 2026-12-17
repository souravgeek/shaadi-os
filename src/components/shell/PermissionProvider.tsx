"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Capability } from "@/domain/permissions";

const Permissions = createContext<readonly Capability[]>([]);

export function PermissionProvider({ grants, children }: { grants: Capability[]; children: ReactNode }) {
  return <Permissions.Provider value={grants}>{children}</Permissions.Provider>;
}

// UX only. Every write is authorised again using the server's current policy.
export function usePermission(capability: Capability) {
  return useContext(Permissions).includes(capability);
}
