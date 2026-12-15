import { listGuests, weddingState } from "@/server/services";
import { GuestsWorkspace } from "@/components/guests/GuestsWorkspace";

export const dynamic = "force-dynamic";

export default async function GuestsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = weddingState(id);
  const { guests, invites } = listGuests(id);
  const events = s.events.filter((e) => e.enabled).map((e) => ({ id: e.id, name: e.name, date: e.date, time: e.time, planned: e.guestsBride + e.guestsGroom }));
  return (
    <GuestsWorkspace
      weddingId={id}
      couple={`${s.wedding.coupleNames.bride} & ${s.wedding.coupleNames.groom}`}
      guests={guests}
      invites={invites}
      events={events}
      headcounts={s.headcounts}
    />
  );
}
