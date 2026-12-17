import Link from "next/link";
import { weddingState } from "@/server/services";
import { pageCtx } from "@/server/page";
import { cx } from "@/lib/format";
import { ritualsFor, tipsFor } from "@/domain/templates";
import { isBlocked, isOverdue } from "@/domain/checklist";
import { addDays, today } from "@/domain/dates";
import { TaskRow } from "@/components/checklist/TaskRow";
import { AddTask } from "@/components/checklist/AddTask";
import { SectionTitle } from "@/components/ui";

export const dynamic = "force-dynamic";

const ARRANGED: Record<string, string> = { bride_family: "Bride's family", groom_family: "Groom's family", both: "Both families", pandit: "Pandit" };

const FILTERS: [string, string][] = [["all", "All"], ["mine", "Mine"], ["bride", "Bride's side"], ["groom", "Groom's side"], ["overdue", "Overdue"], ["week", "This week"]];

export default async function ChecklistPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ f?: string }> }) {
  const { id } = await params;
  const { f = "all" } = await searchParams;
  const { viewer, allow } = await pageCtx(id);
  const s = weddingState(id);
  const t = today();
  const in30 = addDays(t, 30);
  const in90 = addDays(t, 90);
  const main = s.wedding.mainDate;
  const side = new Map(s.contacts.map((c) => [c.id, c.side]));
  const in7 = addDays(t, 7);
  const visible = allow("tasks.all") ? s.tasks : s.tasks.filter((x) => x.ownerContactId === viewer.contactId);
  const tasks = [...visible]
    .filter((x) => f === "all" || (f === "mine" && x.ownerContactId === viewer.contactId) || ((f === "bride" || f === "groom") && x.ownerContactId && side.get(x.ownerContactId) === f) || (f === "overdue" && isOverdue(x, t)) || (f === "week" && x.status !== "done" && !!x.dueDate && x.dueDate <= in7))
    .sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));
  const groups: [string, typeof tasks][] = [
    ["Overdue", tasks.filter((x) => isOverdue(x, t))],
    ["Next 30 days", tasks.filter((x) => x.status !== "done" && x.dueDate && x.dueDate >= t && x.dueDate <= in30)],
    ["1–3 months", tasks.filter((x) => x.status !== "done" && x.dueDate && x.dueDate > in30 && x.dueDate <= in90 && (!main || x.dueDate <= main))],
    ["Later", tasks.filter((x) => x.status !== "done" && (!x.dueDate || (x.dueDate > in90 && (!main || x.dueDate <= main))))],
    ["After the wedding", tasks.filter((x) => x.status !== "done" && main && x.dueDate && x.dueDate > main)],
    ["Done", tasks.filter((x) => x.status === "done")],
  ];
  const rituals = ritualsFor(s.wedding.traditionIds);
  const enabledKeys = new Set(s.events.filter((e) => e.enabled).map((e) => e.templateKey));
  const eventName = (k: string) => s.events.find((e) => e.templateKey === k)?.name ?? k;
  const eventDate = (k: string) => s.events.find((e) => e.templateKey === k)?.date;
  const contacts = s.contacts.map((c) => ({ id: c.id, name: c.name, relation: c.relation }));
  const done = s.tasks.filter((x) => x.status === "done").length;

  return (
    <div className="space-y-6">
      <header className="border-b border-rule pb-4">
        <h1 className="font-serif text-3xl">Tasks and rituals</h1>
        <p className="mt-1 text-sm text-muted">{done} of {s.tasks.length} done. Worked back from your wedding date; booking a vendor ticks off its task automatically.</p>
        <nav className="mt-3 flex flex-wrap gap-1.5" aria-label="Filter tasks">
          {FILTERS.map(([k, l]) => <Link key={k} href={`/w/${id}/checklist${k === "all" ? "" : `?f=${k}`}`} className={cx("chip border px-3 py-1", f === k ? "border-ink bg-ink text-ivory" : "border-line")}>{l}</Link>)}
        </nav>
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {groups.map(([label, list]) =>
            list.length ? (
              <section key={label}>
                <h2 className="font-serif text-lg">{label} <span className="text-sm text-muted">({list.length})</span></h2>
                <ul className="divide-y divide-rule border-y border-rule">
                  {list.map((task) => (
                    <TaskRow key={task.id} task={task} blocked={isBlocked(task, s.tasks)} overdue={isOverdue(task, t)} contacts={contacts} canEdit={allow("tasks.own")} blockers={task.dependsOn.map((k) => s.tasks.find((x) => x.templateKey === k)?.title).filter(Boolean) as string[]} />
                  ))}
                </ul>
              </section>
            ) : null,
          )}
          {!tasks.length && <p className="text-sm text-muted">No tasks match this filter.</p>}
          {allow("tasks.own") && <AddTask weddingId={id} />}
        </div>

        <aside className="space-y-5">
          <section>
            <SectionTitle title="Rituals and samagri" sub="What's needed for each ritual, who arranges it, and when to buy it." />
            {rituals.filter((r) => enabledKeys.has(r.eventKey)).length ? (
              <ul className="space-y-3 text-sm">
                {rituals
                  .filter((r) => enabledKeys.has(r.eventKey))
                  .map((r, i) => {
                    const d = eventDate(r.eventKey);
                    return (
                      <li key={i}>
                        <div className="text-xs font-medium text-maroon-700">{eventName(r.eventKey)}</div>
                        <div>{r.item}</div>
                        <div className="text-xs text-muted">
                          {ARRANGED[r.arrangedBy] ?? r.arrangedBy} · buy by {d ? addDays(d, -r.buyByOffsetDays) : `${r.buyByOffsetDays} days before`}
                        </div>
                      </li>
                    );
                  })}
              </ul>
            ) : (
              <p className="text-sm text-muted">Your tradition doesn&apos;t have a ritual list yet. Ask the assistant, or add tasks yourself.</p>
            )}
          </section>
          <section className="border-t border-rule pt-4">
            <SectionTitle title="Tips for your tradition" />
            <ul className="list-disc space-y-2 pl-4 text-sm text-muted">
              {tipsFor(s.wedding.traditionIds).map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
