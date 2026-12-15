"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

export function VerifyButton({ vendorId }: { vendorId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="btn-primary px-3 py-1 text-xs"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await api(`/api/admin/vendors/${vendorId}/verify`, "POST", { verified: true });
        router.refresh();
      }}
    >
      Verify
    </button>
  );
}
