"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

export function RequestPayment({ bookingId, milestoneIndex }: { bookingId: string; milestoneIndex: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="btn-secondary px-3 py-1 text-xs"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await api("/api/payment-requests", "POST", { bookingId, milestoneIndex });
        setBusy(false);
        router.refresh();
      }}
    >
      Request payment
    </button>
  );
}
