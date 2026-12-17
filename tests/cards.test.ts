import { describe, expect, it } from "vitest";
import { cardLines, initialCard, wrap } from "@/components/cards/design";

const event = { id: "e1", name: "Mehendi", date: "2027-03-08", time: "17:00", venue: "Garden, Jaipur" };

describe("wedding cards", () => {
  it("uses the event details without changing the plan", () => {
    const card = initialCard("Invitation", event, "A & B");
    expect(cardLines(card)).toMatchObject({ names: "A & B", event: "Mehendi", when: "8 March 2027  ·  17:00", venue: "Garden, Jaipur" });
    card.venue = "New venue";
    expect(event.venue).toBe("Garden, Jaipur");
  });

  it("omits unset details and keeps non-event cards independent of the schedule", () => {
    expect(cardLines(initialCard("Save the date", event, "A & B")).when).toBe("8 March 2027");
    for (const kind of ["Custom", "Thank you"] as const) {
      expect(cardLines(initialCard(kind, event, "A & B"))).toMatchObject({ event: "", when: "", venue: "" });
    }
    expect(cardLines(initialCard("Invitation", { ...event, date: "", time: "" }, "")).when).toBe("");
  });

  it("wraps at word boundaries and preserves intentional line breaks", () => {
    expect(wrap("Join us here\nआज", line => line.length <= 8)).toEqual(["Join us", "here", "आज"]);
    expect(wrap("   ", () => true)).toEqual([]);
  });
});
