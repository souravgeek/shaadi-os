import { CITIES } from "@/domain/config";
import { getWedding } from "@/server/services";
import { EventsPlanner } from "@/components/EventsPlanner";

export const dynamic = "force-dynamic";

export default async function EventsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { events } = getWedding(id);
  return (
    <div className="space-y-4">
      <header>
        <h1 className="font-serif text-2xl font-semibold">Event planner</h1>
        <p className="text-sm text-muted">Turn events on or off, move them to another city, and set guest counts. Vendor needs and the checklist update to match.</p>
      </header>
      <EventsPlanner weddingId={id} initial={[...events].sort((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9"))} cities={CITIES} />
    </div>
  );
}
