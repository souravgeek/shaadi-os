import { COMMON_CHECKLIST } from "./config";
import { templatesFor } from "./templates";
import { addDays, daysBetween } from "./dates";
import type { ChecklistItemTemplate, Task } from "./types";

const NON_VENDOR = new Set(["planning", "guests", "legal"]);

/**
 * Generate the checklist working backward from the main date (brief §6.6).
 * Items tied to a vendor category that does not apply to this wedding are skipped.
 * If a due date is already in the past (late planner), it is compressed into the
 * time left, keeping the original order, so nothing starts life overdue.
 */
export function generateTasks(opts: {
  weddingId: string;
  traditionIds: string[];
  applicable: string[];
  mainDate?: string;
  today: string;
  newId: () => string;
}): Task[] {
  const items: ChecklistItemTemplate[] = [
    ...COMMON_CHECKLIST,
    ...templatesFor(opts.traditionIds).flatMap((t) => t.checklist),
  ];
  const applicable = new Set(opts.applicable);
  const keep = items.filter((i) => {
    if (i.onlyIfCategory && !applicable.has(i.onlyIfCategory)) return false;
    return NON_VENDOR.has(i.category) || applicable.has(i.category);
  });
  const seen = new Set<string>();
  const unique = keep.filter((i) => (seen.has(i.key) ? false : (seen.add(i.key), true)));
  unique.sort((a, b) => b.offsetDays - a.offsetDays);

  const daysLeft = opts.mainDate ? daysBetween(opts.today, opts.mainDate) : undefined;
  const maxOffset = Math.max(...unique.map((i) => i.offsetDays), 1);

  return unique.map((i) => {
    let dueDate: string | undefined;
    if (opts.mainDate && daysLeft !== undefined) {
      let offset = i.offsetDays;
      if (offset > 0 && daysLeft < maxOffset) {
        // compress pre-wedding items into the remaining window, proportionally
        const compressed = Math.floor((offset / maxOffset) * Math.max(daysLeft - 1, 0));
        offset = Math.min(offset, compressed);
      }
      dueDate = addDays(opts.mainDate, -offset);
    }
    return {
      id: opts.newId(),
      weddingId: opts.weddingId,
      templateKey: i.key,
      title: i.title,
      category: i.category,
      dueDate,
      dependsOn: i.dependsOn ?? [],
      status: "todo" as const,
    };
  });
}

export function isBlocked(task: Task, all: Task[]): boolean {
  return task.dependsOn.some((k) => all.find((t) => t.templateKey === k && t.status !== "done"));
}

export function isOverdue(task: Task, today: string): boolean {
  return task.status !== "done" && !!task.dueDate && task.dueDate < today;
}
