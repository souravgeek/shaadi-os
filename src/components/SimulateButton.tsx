"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

/** Demo mode: vendors respond to leads (seen → called → quote) and raise booking advances. */
export function SimulateButton({ weddingId }: { weddingId: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  return (
    <span className="inline-flex items-center gap-2">
      <button
        className="btn-secondary px-3 py-1.5 text-xs"
        onClick={async () => {
          const r = await api<{ moved: string[] }>("/api/demo/simulate-vendors", "POST", { weddingId });
          setMsg(r.moved.length ? `${r.moved.length} vendor update${r.moved.length > 1 ? "s" : ""}` : "No pending vendor actions");
          router.refresh();
        }}
      >
        ⚡ Simulate vendor replies
      </button>
      {msg && <span className="text-xs text-muted">{msg}</span>}
    </span>
  );
}
