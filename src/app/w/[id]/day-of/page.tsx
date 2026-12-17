import { allows } from "@/domain/permissions";
import { notFound } from "next/navigation";
import { DayOf } from "@/components/dayof/DayOf";
import { pageCtx } from "@/server/page";
import { dayOfState } from "@/server/planning";
import { fmtDay } from "@/lib/format";
import { eventColor } from "@/lib/eventColor";

export const dynamic = "force-dynamic";

export default async function DayOfPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { viewer, allow } = await pageCtx(id);
  if (!allows(viewer, "dayof.view")) notFound();
  const s = dayOfState(id);
  return (
    <div className="space-y-6">
      <header className="border-b border-rule pb-4">
        <h1 className="font-serif text-3xl">Day-of</h1>
        <p className="mt-1 text-sm text-muted">The run-of-show for each event. Mark a block late and everything after it moves, with a note queued for each vendor affected.</p>
      </header>
      <DayOf
        weddingId={id}
        events={s.events.map((e) => ({ id: e.event.id, name: e.event.name, when: `${fmtDay(e.event.date)}${e.event.startTime ? `, ${e.event.startTime}` : ""}`, color: eventColor(e.event.templateKey), schedule: e.schedule, vendors: e.vendors, checkins: e.checkins.map((c) => ({ categoryId: c.categoryId, status: c.status })) }))}
        notices={s.notices.map((n) => ({ id: n.id, to: n.to, text: n.text, at: n.at }))}
        emergency={s.emergency}
        duties={s.duties.filter((d) => d.tasks.length && (allow("tasks.all") || d.contact.id === viewer.contactId)).map((d) => ({ name: d.contact.name, relation: d.contact.relation, tasks: d.tasks.map((t) => t.title) }))}
        canRun={allow("dayof.run")}
      />
    </div>
  );
}
