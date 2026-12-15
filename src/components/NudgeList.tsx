"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Suggestion } from "@/domain/types";
import { api } from "@/lib/api";
import { SeverityChip } from "./ui";

export function NudgeList({ weddingId, items, compact }: { weddingId: string; items: Suggestion[]; compact?: boolean }) {
  const router = useRouter();
  const [hidden, setHidden] = useState<string[]>([]);
  const act = async (key: string, action: "dismiss" | "snooze") => {
    setHidden((h) => [...h, key]);
    await api(`/api/weddings/${weddingId}/suggestions/${encodeURIComponent(key)}`, "POST", { action });
    router.refresh();
  };
  const list = items.filter((i) => !hidden.includes(i.key));
  if (!list.length) return <p className="text-sm text-muted">You&apos;re all caught up.</p>;
  return (
    <ul className="space-y-3">
      {list.map((s) => (
        <li key={s.key} className="rounded-xl border border-line p-3">
          <div className="flex items-start gap-2">
            <SeverityChip s={s.severity} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">{s.title}</div>
              {!compact && <div className="mt-0.5 text-sm text-muted">{s.body}</div>}
            </div>
          </div>
          <div className="mt-2 flex gap-1">
            {s.href && (
              <Link href={s.href} className="btn-primary px-2.5 py-1 text-xs">
                {s.actionLabel ?? "Act"}
              </Link>
            )}
            <button className="btn-ghost px-2 py-1 text-xs" onClick={() => act(s.key, "snooze")}>
              Snooze
            </button>
            <button className="btn-ghost px-2 py-1 text-xs text-muted" onClick={() => act(s.key, "dismiss")}>
              Dismiss
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
