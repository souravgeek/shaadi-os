import { weddingState } from "@/server/services";
import { ritualsFor, tipsFor } from "@/domain/templates";
import { isBlocked, isOverdue } from "@/domain/checklist";
import { addDays, today } from "@/domain/dates";
import { TaskRow } from "@/components/checklist/TaskRow";
import { AddTask } from "@/components/checklist/AddTask";
import { SectionTitle } from "@/components/ui";

export const dynamic = "force-dynamic";

const ARRANGED: Record<string, string> = { bride_family: "Bride's family", groom_family: "Groom's family", both: "Both families", pandit: "Pandit" };

export default async function ChecklistPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = weddingState(id);
  const t = today();
  const in30 = addDays(t, 30);
  const in90 = addDays(t, 90);
  const main = s.wedding.mainDate;
  const tasks = [...s.tasks].sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));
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
  const contacts = s.contacts.map((c) => ({ id: c.id, name: c.name }));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-2xl font-semibold">Timeline and checklist</h1>
        <p className="text-sm text-muted">Worked back from your wedding date, based on your tradition, events and city. Assign each task to someone in the family.</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {groups.map(([label, list]) =>
            list.length ? (
              <section key={label} className="card">
                <SectionTitle title={`${label} (${list.length})`} />
                <ul className="divide-y divide-line">
                  {list.map((task) => (
                    <TaskRow key={task.id} task={task} blocked={isBlocked(task, s.tasks)} overdue={isOverdue(task, t)} contacts={contacts} blockers={task.dependsOn.map((k) => s.tasks.find((x) => x.templateKey === k)?.title).filter(Boolean) as string[]} />
                  ))}
                </ul>
              </section>
            ) : null,
          )}
          <AddTask weddingId={id} />
        </div>

        <aside className="space-y-5">
          <section className="card">
            <SectionTitle title="Rituals and samagri" sub="What's needed for each ritual, who arranges it, and when to buy it." />
            {rituals.filter((r) => enabledKeys.has(r.eventKey)).length ? (
              <ul className="space-y-3 text-sm">
                {rituals
                  .filter((r) => enabledKeys.has(r.eventKey))
                  .map((r, i) => {
                    const d = eventDate(r.eventKey);
                    return (
                      <li key={i}>
                        <div className="text-xs font-medium uppercase tracking-wide text-maroon-600">{eventName(r.eventKey)}</div>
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
          <section className="card">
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
