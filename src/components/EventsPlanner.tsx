"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { City } from "@/domain/config";
import type { WeddingEvent } from "@/domain/types";
import { api } from "@/lib/api";
import { EventEditor, type EditableEvent } from "./EventEditor";

export function EventsPlanner({ weddingId, initial, cities }: { weddingId: string; initial: WeddingEvent[]; cities: City[] }) {
  const router = useRouter();
  const [events, setEvents] = useState<EditableEvent[]>(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  return (
    <div>
      <EventEditor events={events} onChange={(e) => { setEvents(e); setState("idle"); }} cities={cities} />
      <div className="sticky bottom-16 mt-4 flex items-center justify-end gap-3 md:bottom-4">
        {state === "saved" && <span className="text-sm text-henna-600">Saved ✓</span>}
        <button
          className="btn-primary px-6"
          disabled={state === "saving"}
          onClick={async () => {
            setState("saving");
            const saved = await api<WeddingEvent[]>(`/api/weddings/${weddingId}/events`, "PUT", { events: events.map((e) => ({ ...e, id: e.id.startsWith("new_") ? undefined : e.id })) });
            setEvents(saved);
            setState("saved");
            router.refresh();
          }}
        >
          {state === "saving" ? "Saving…" : "Save events"}
        </button>
      </div>
    </div>
  );
}
