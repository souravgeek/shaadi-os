import { allows } from "@/domain/permissions";
import { notFound } from "next/navigation";
import { StayBoard } from "@/components/stay/StayBoard";
import { pageCtx } from "@/server/page";
import { stayState } from "@/server/planning";

export const dynamic = "force-dynamic";

export default async function StayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { viewer, allow } = await pageCtx(id);
  if (!allows(viewer, "stay.view")) notFound();
  const s = stayState(id, viewer);
  return (
    <div className="space-y-6">
      <header className="border-b border-rule pb-4">
        <h1 className="font-serif text-3xl">Stay and travel</h1>
        <p className="mt-1 text-sm text-muted">Rooms needed are worked out from guests who asked for a room, their dates and household size. Arrivals come from the same guest list.</p>
      </header>
      <StayBoard weddingId={id} grid={s.grid} hotels={s.hotels} households={s.households} allocations={s.allocations} lists={s.lists} arrivals={s.arrivals.map((a) => ({ name: a.guest.name, household: a.guest.group ?? a.guest.name, people: a.people, arrival: a.guest.arrival, departure: a.guest.departure, mode: a.guest.travelMode, point: a.guest.arrivalPoint, city: a.guest.city }))} canManage={allow("stay.manage")} showMoney={allow("budget.view")} mainDate={s.wedding.mainDate} />
    </div>
  );
}
