import { allows } from "@/domain/permissions";
import { notFound } from "next/navigation";
import { CardMaker } from "@/components/cards/CardMaker";
import { cityLabel } from "@/domain/config";
import { pageCtx } from "@/server/page";
import { readDB } from "@/server/store";

export default async function CardsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { wedding, viewer } = await pageCtx(id);
  if (!allows(viewer, "cards.create")) notFound();
  const city = wedding.weddingCity;
  const events = readDB().events.filter(e => e.weddingId === id && e.enabled);
  const occasions = [
    { id: "", name: "Wedding", date: wedding.mainDate ?? "", time: "", venue: city ? cityLabel(city) : "" },
    ...events.map(e => ({
      id: e.id, name: e.name, date: e.date ?? "", time: e.startTime ?? "",
      venue: [e.venueName, (e.city || city) && cityLabel(e.city || city)].filter(Boolean).join(", "),
    })),
  ];
  const { bride, groom } = wedding.coupleNames;
  return <CardMaker key={id} weddingId={id} names={[bride, groom].filter(Boolean).join(" & ")} occasions={occasions} />;
}
