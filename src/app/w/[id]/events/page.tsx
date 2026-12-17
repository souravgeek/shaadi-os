import { CITIES, cityById } from "@/domain/config";
import { toggleImpact } from "@/domain/eventChecks";
import { templatesFor } from "@/domain/templates";
import { EventsTimeline } from "@/components/events/EventsTimeline";
import { pageCtx } from "@/server/page";
import { weddingState } from "@/server/services";

export const dynamic = "force-dynamic";

export default async function EventsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { allow } = await pageCtx(id);
  const s = weddingState(id);
  const perPlate = s.menus.length ? Math.round(s.menus.reduce((a, m) => a + m.cost.perPlate, 0) / s.menus.length) : Math.round(1800 * (cityById(s.wedding.weddingCity)?.priceIndex ?? 1));
  const events = s.events.map((e) => ({ event: e, impact: toggleImpact(e, s.events, allow("budget.view") ? perPlate : 0), capacity: s.capacity.find((c) => c.eventId === e.id) }));
  return (
    <div className="space-y-6">
      <header className="border-b border-rule pb-4">
        <h1 className="font-serif text-3xl">Events</h1>
        <p className="mt-1 text-sm text-muted">
          {s.events.filter((e) => e.enabled).length} of {s.events.length} events are on. Every screen (home, guests, menu, budget, tasks) reads this same list.
        </p>
      </header>
      <EventsTimeline
        weddingId={id}
        events={events}
        checks={s.checks}
        cities={CITIES.map((c) => ({ id: c.id, label: c.label }))}
        canEdit={allow("events.edit")}
        canToggle={allow("events.toggle")}
        alcoholFree={templatesFor(s.wedding.traditionIds).some((t) => t.alcoholFree)}
        weddingPincode={s.wedding.pincode}
        showMoney={allow("budget.view")}
      />
    </div>
  );
}
