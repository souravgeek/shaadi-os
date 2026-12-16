import { cityLabel } from "@/domain/config";
import { indexInvites, isInvited } from "@/domain/guests";
import { RsvpForm } from "@/components/rsvp/RsvpForm";
import { BRAND } from "@/lib/brand";
import { fmtDay } from "@/lib/format";
import { readRsvpToken } from "@/server/links";
import { loadDB, readDB } from "@/server/store";

export const dynamic = "force-dynamic";

/** Household RSVP page: no account, one household, works from a WhatsApp link (Part A §5.3). */
export default async function RsvpPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await loadDB();
  const t = readRsvpToken(token);
  const db = readDB();
  const w = t && db.weddings.find((x) => x.id === t.weddingId);
  const members = w ? db.guests.filter((g) => g.weddingId === w.id && (g.group || g.name) === t!.household && g.approval !== "pending") : [];
  if (!t || !w || !members.length)
    return <main className="mx-auto max-w-md px-4 py-20 text-center"><h1 className="font-serif text-3xl">This link doesn't work</h1><p className="mt-2 text-muted">Ask the family to send you a fresh one.</p></main>;
  const idx = indexInvites(db.invites.filter((i) => i.weddingId === w.id));
  const events = db.events.filter((e) => e.weddingId === w.id && e.enabled && members.some((g) => isInvited(idx, g.id, e.id))).sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
  const head = members[0];
  const people = members.reduce((s, g) => s + 1 + g.plusOnes, 0);
  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <p className="text-sm text-muted">{BRAND.name}{w.isDemo ? " · sample wedding" : ""}</p>
      <h1 className="mt-2 font-serif text-4xl leading-tight">{w.coupleNames.bride} &amp; {w.coupleNames.groom}</h1>
      <p className="mt-2 text-muted">Dear {t.household.replace(/\s*\(.*\)$/, "")} family, you're invited. Tell us who can come to each event.</p>
      <RsvpForm
        token={token}
        people={people}
        events={events.map((e) => ({ id: e.id, name: e.name, when: `${fmtDay(e.date)}${e.startTime ? `, ${e.startTime}` : ""}`, where: `${e.venueName ? `${e.venueName}, ` : ""}${cityLabel(e.city)}`, dress: e.dressCode, current: idx.get(`${head.id}:${e.id}`)?.rsvp }))}
        initial={{ needsStay: head.needsStay, arrival: head.arrival ?? "", departure: head.departure ?? "", travelMode: head.travelMode ?? "", dietary: head.dietary ?? "" }}
      />
      <p className="mt-10 text-xs text-muted">This link is only for your household. Your answers go to the couple and their family; nobody else.</p>
    </main>
  );
}
