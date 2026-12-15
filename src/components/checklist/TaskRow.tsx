"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Task } from "@/domain/types";
import { api } from "@/lib/api";
import { cx, fmtDate } from "@/lib/format";

export function TaskRow({ task, blocked, overdue, contacts, blockers }: { task: Task; blocked: boolean; overdue: boolean; contacts: { id: string; name: string }[]; blockers: string[] }) {
  const router = useRouter();
  const [status, setStatus] = useState(task.status);
  const patch = async (p: Partial<Task>) => {
    await api(`/api/tasks/${task.id}`, "PATCH", p);
    router.refresh();
  };
  return (
    <li className="flex flex-wrap items-center gap-3 py-2.5">
      <button
        aria-label={status === "done" ? "Mark not done" : "Mark done"}
        onClick={() => {
          const next = status === "done" ? "todo" : "done";
          setStatus(next);
          patch({ status: next });
        }}
        className={cx("grid h-5 w-5 shrink-0 place-items-center rounded-md border text-xs", status === "done" ? "border-henna-600 bg-henna-600 text-white" : "border-line")}
      >
        {status === "done" && "✓"}
      </button>
      <div className="min-w-0 flex-1">
        <div className={cx("text-sm", status === "done" && "text-muted line-through")}>{task.title}</div>
        <div className="text-xs text-muted">
          <span className={overdue ? "font-medium text-risk-600" : ""}>{task.dueDate ? `due ${fmtDate(task.dueDate)}` : "no date"}</span>
          <span className="capitalize"> · {task.category.replace("_", " ")}</span>
          {blocked && status !== "done" && <span className="text-warn-600"> · waiting on: {blockers.join(", ")}</span>}
        </div>
      </div>
      <select className="input w-36 py-1 text-xs" value={task.ownerContactId ?? ""} onChange={(e) => patch({ ownerContactId: e.target.value || undefined })} aria-label="Owner">
        <option value="">Unassigned</option>
        {contacts.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
    </li>
  );
}
