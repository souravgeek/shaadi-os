import { describe, expect, it } from "vitest";
import { applicableCategories, computeProgress, eventProgress } from "@/domain/progress";
import { booking, decision, event } from "./fixtures";

describe("progress percentage", () => {
  const events = [
    event({ vendorCategories: ["venue", "caterer", "photographer"] }),
    event({ vendorCategories: ["venue", "mehendi"] }),
    event({ vendorCategories: ["dj_sound"], enabled: false }),
  ];

  it("applicable = union of enabled events' categories", () => {
    expect(applicableCategories(events, []).sort()).toEqual(["caterer", "mehendi", "photographer", "venue"]);
  });

  it("0% with nothing finalized", () => {
    expect(computeProgress(events, [], []).pct).toBe(0);
  });

  it("counts platform bookings and off-platform 'yes' decisions once each", () => {
    const p = computeProgress(
      events,
      [booking({ categoryId: "venue" }), booking({ categoryId: "venue" })],
      [decision({ categoryId: "photographer" }), decision({ categoryId: "caterer", decision: "looking" })],
    );
    expect(p.finalized.sort()).toEqual(["photographer", "venue"]);
    // denominator = required categories only (venue, caterer, photographer); mehendi is optional
    expect(p.applicable.sort()).toEqual(["caterer", "photographer", "venue"]);
    expect(p.optional).toEqual(["mehendi"]);
    expect(p.pct).toBe(67);
  });

  it("'not needed' removes a category from the denominator", () => {
    const p = computeProgress(events, [booking({ categoryId: "venue" })], [decision({ categoryId: "mehendi", decision: "not_needed" })]);
    expect(p.applicable).not.toContain("mehendi");
    expect(p.optional).not.toContain("mehendi");
    expect(p.pct).toBe(33);
  });

  it("cancelled bookings do not count", () => {
    expect(computeProgress(events, [booking({ status: "cancelled" })], []).pct).toBe(0);
  });

  it("finalized categories outside the applicable set are ignored", () => {
    expect(computeProgress(events, [booking({ categoryId: "fireworks" })], []).pct).toBe(0);
  });

  it("100% when all applicable are finalized; empty wedding is 0%", () => {
    const all = ["venue", "caterer", "photographer"].map((c) => decision({ categoryId: c }));
    expect(computeProgress(events, [], all).pct).toBe(100);
    expect(computeProgress([], [], []).pct).toBe(0);
  });

  it("per-event progress", () => {
    const ev = event({ vendorCategories: ["venue", "caterer", "decorator", "photographer"] });
    expect(eventProgress(ev, new Set(["venue"]), new Set(["decorator"]))).toBe(33);
    // events that need no vendors say "Nothing to book" (null), never 100%
    expect(eventProgress(event({ vendorCategories: [] }), new Set(), new Set())).toBeNull();
    expect(eventProgress(event({ vendorCategories: ["photographer"] }), new Set(), new Set())).toBe(0);
    expect(eventProgress(event({ vendorCategories: ["mehendi", "return_gifts"] }), new Set(), new Set())).toBeNull();
  });
});
