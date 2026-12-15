"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

export function AddTask({ weddingId }: { weddingId: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [dueDate, setDue] = useState("");
  return (
    <form
      className="card flex flex-wrap gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim()) return;
        await api(`/api/weddings/${weddingId}/tasks`, "POST", { title, dueDate: dueDate || undefined });
        setTitle("");
        setDue("");
        router.refresh();
      }}
    >
      <input className="input flex-1" placeholder="Add your own task, e.g. book mehendi for the aunts" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input type="date" className="input w-40" value={dueDate} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
      <button className="btn-primary">Add</button>
    </form>
  );
}
