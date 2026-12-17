import { expect, it } from "vitest";
import { buildSeedDB, sampleSchedules } from "@/server/seed/demo";
import { emptyDB } from "@/server/store";
import type { WeddingEvent } from "@/domain/types";

it("shows the same ceremony details in the lightweight preview and the full demo", () => {
  const preview = sampleSchedules();
  const demo = buildSeedDB(emptyDB());
  const timeline = (events: WeddingEvent[]) => events.filter(event => event.enabled)
    .map(({ weddingId, name, date, startTime, guestsBride, guestsGroom, venueName, dressCode }) =>
      ({ weddingId, name, date, startTime, guestsBride, guestsGroom, venueName, dressCode }));
  expect(preview.weddings.map(w => w.id)).toEqual(demo.weddings.map(w => w.id));
  expect(timeline(preview.events)).toEqual(timeline(demo.events));
});
