"use client";

import { usePermission } from "../shell/PermissionProvider";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Task } from "@/domain/types";
import { api } from "@/lib/api";
import { cx, fmtDate } from "@/lib/format";
import { Icon } from "../Icon";
import { PersonChip } from "../ui";

type C = { id: string; name: string; relation: string };

/** One task: a single owner chip with relation, due date and status (Part A §1.2). */
export function TaskRow({ task, blocked, overdue, contacts, blockers, canEdit }: { task: Task; blocked: boolean; overdue: boolean; contacts: C[]; blockers: string[]; canEdit: boolean }) {
  const router = useRouter();
  const canAssign = usePermission("tasks.all");
  const [status, setStatus] = useState(task.status);
  const [picking, setPicking] = useState(false);
  const [err, setErr] = useState("");
  const owner = contacts.find((c) => c.id === task.ownerContactId);
  const patch = async (p: Partial<Task>) => {
    setErr("");
    try {
      await api(`/api/tasks/${task.id}`, "PATCH", p);
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
      setStatus(task.status);
    }
  };
  return (
    <li className="flex flex-wrap items-center gap-3 py-2.5">
      <button
        aria-label={status === "done" ? `Mark "${task.title}" not done` : `Mark "${task.title}" done`}
        disabled={!canEdit}
        onClick={() => {
          const next = status === "done" ? "todo" : "done";
          setStatus(next);
          patch({ status: next });
        }}
        className={cx("grid h-6 w-6 shrink-0 place-items-center rounded-[6px] border", status === "done" ? "border-henna-600 bg-henna-600 text-white" : "border-line bg-paper")}
      >
        {status === "done" && <Icon name="check" className="task-check" size={14} />}
      </button>
      <div className="min-w-0 flex-1">
        <div className={cx("text-sm", status === "done" && "text-muted line-through")}>{task.title}</div>
        <div className="text-xs text-muted">
          <span className={overdue ? "font-medium text-risk-600" : ""}>{task.dueDate ? `Due ${fmtDate(task.dueDate)}` : "No date"}</span>
          {task.autoCompletedBy && status === "done" && <span> · done automatically ({task.autoCompletedBy})</span>}
          {blocked && status !== "done" && <span className="text-warn-600"> · waiting on: {blockers.join(", ")}</span>}
          {err && <span className="text-risk-600"> · {err}</span>}
        </div>
      </div>
      {picking ? (
        <select autoFocus className="input w-48 py-1 text-xs" value={task.ownerContactId ?? ""} onBlur={() => setPicking(false)} onChange={(e) => { setPicking(false); patch({ ownerContactId: e.target.value || undefined }); }} aria-label="Who owns this task">
          <option value="">Unassigned</option>
          {contacts.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.relation})</option>)}
        </select>
      ) : (
        <button disabled={!canAssign} onClick={() => setPicking(true)} className="rounded-full px-1 hover:bg-rule" aria-label="Change owner">
          <PersonChip name={owner?.name} relation={owner?.relation} />
        </button>
      )}
    </li>
  );
}
