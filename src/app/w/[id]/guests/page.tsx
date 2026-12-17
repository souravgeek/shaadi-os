import { canEditGuest } from "@/domain/permissions";
import Link from "next/link";
import { headers } from "next/headers";
import { GuestsWorkspace } from "@/components/guests/GuestsWorkspace";
import { GuestTools } from "@/components/guests/GuestTools";
import { pageCtx } from "@/server/page";
import { rsvpToken } from "@/server/links";
import { listGuests, quotaUsage, weddingState } from "@/server/services";
import { readDB } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function GuestsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { viewer, allow } = await pageCtx(id);
  const s = weddingState(id);
  const { guests, invites } = listGuests(id, viewer);
  const approved = guests.filter((g) => g.approval !== "pending");
  const events = s.events.filter((e) => e.enabled).map((e) => ({ id: e.id, name: e.name, date: e.date, time: e.startTime, planned: e.guestsBride + e.guestsGroom }));
  const db = readDB();
  const me = s.contacts.find((c) => c.id === viewer.contactId);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const householdSizes = new Map<string, number>();
  if (allow("guests.edit_side") || allow("guests.edit_all")) {
    for (const g of approved) {
      if (!canEditGuest(viewer, g)) continue;
      const name = g.group || g.name;
      householdSizes.set(name, (householdSizes.get(name) ?? 0) + 1 + g.plusOnes);
    }
  }
  const households = [...householdSizes.keys()].sort().map(name => ({
    name, people: householdSizes.get(name)!, link: `${origin}/rsvp/${rsvpToken(id, name)}`,
  }));
  const quotas = s.contacts.filter((c) => c.quota).map((c) => ({ name: c.name, relation: c.relation, quota: c.quota!, used: quotaUsage(db, id, c.id) }));
  const segments = {
    "Out of town": approved.filter((g) => g.needsStay || (g.city && s.wedding.weddingCity && !g.city.toLowerCase().startsWith(s.wedding.weddingCity))).length,
    Elders: approved.filter((g) => g.elder).length,
    "With kids": approved.filter((g) => (g.kids ?? 0) > 0).length,
    "Need pickup": approved.filter((g) => g.needsTravel).length,
    "Need a room": approved.filter((g) => g.needsStay).length,
    Jain: approved.filter((g) => g.dietary === "jain").length,
    VIP: approved.filter((g) => g.vip).length,
    "No answer to calls": approved.filter((g) => g.lastCall?.outcome === "no_answer").length,
  };
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-2">
        {allow("cards.create") && <Link className="btn-secondary" href={`/w/${id}/cards`}>Make an invitation or card</Link>}
        {allow("guests.export") && <a className="btn-secondary" href={`/api/weddings/${id}/guests/export`}>Download guests</a>}
        {allow("guests.campaign") && <Link className="btn-primary" href={`/w/${id}/communications?tab=calls`}>Preview AI invitation calls</Link>}
      </div>
      <GuestTools
        weddingId={id}
        capacity={s.capacity}
        pending={allow("guests.edit_all") ? guests.filter((g) => g.approval === "pending").map((g) => ({ id: g.id, name: g.name, people: 1 + g.plusOnes, addedBy: s.contacts.find((c) => c.id === g.addedByContactId)?.name })) : []}
        myQuota={me?.quota && viewer.role === "family" ? { quota: me.quota, used: quotaUsage(db, id, me.id) } : undefined}
        quotas={allow("guests.edit_all") ? quotas : []}
        households={households}
        segments={segments}
        canImport={allow("guests.edit_side") || allow("guests.edit_own")}
        couple={`${s.wedding.coupleNames.bride} & ${s.wedding.coupleNames.groom}`}
      />
      <GuestsWorkspace editableIds={approved.filter(g => canEditGuest(viewer, g)).map(g => g.id)} demoCalls={!!s.wedding.isDemo && allow("guests.campaign")} weddingId={id} couple={`${s.wedding.coupleNames.bride} & ${s.wedding.coupleNames.groom}`} guests={approved} invites={invites} events={events} headcounts={s.headcounts} />
    </div>
  );
}
