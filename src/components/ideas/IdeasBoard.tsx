"use client";

import { useState } from "react";
import { api } from "@/lib/api";

type Idea = { id: string; type: string; area: string; message: string; status: string; votes: number; reply?: string };
const STATUS: Record<string, string> = { new: "Under review", under_review: "Under review", planned: "Planned", in_progress: "In progress", shipped: "Shipped", not_now: "Not now" };

export function IdeasBoard({ ideas }: { ideas: Idea[] }) {
  const [votes, setVotes] = useState<Record<string, number>>({});
  const [voted, setVoted] = useState<string[]>([]);
  if (!ideas.length) return <p className="mt-8 rounded-[10px] border border-dashed border-line p-6 text-center text-muted">No public ideas yet. Be the first: use the Feedback tab.</p>;
  return (
    <ul className="mt-8 divide-y divide-rule border-y border-rule">
      {ideas.map((i) => (
        <li key={i.id} className="flex gap-4 py-4">
          <button disabled={voted.includes(i.id)} aria-label={`Vote for this idea, ${votes[i.id] ?? i.votes} votes`} onClick={async () => { try { const r = await api<{ votes: number }>(`/api/ideas/${i.id}/vote`, "POST"); setVotes({ ...votes, [i.id]: r.votes }); } catch { /* already voted */ } setVoted([...voted, i.id]); }} className="flex min-h-14 w-14 shrink-0 flex-col items-center justify-center rounded-[6px] border border-line text-sm disabled:opacity-60">
            <span className="font-serif text-xl tnum">{votes[i.id] ?? i.votes}</span>votes
          </button>
          <div>
            <p>{i.message}</p>
            <p className="mt-1 text-xs text-muted">{i.area} · {STATUS[i.status] ?? i.status}</p>
            {i.reply && <p className="mt-1 text-sm text-muted">Reply: {i.reply}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
