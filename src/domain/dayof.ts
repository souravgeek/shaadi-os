import { hhmm, minutesOf } from "./dates";
import type { RunBlock } from "./types";

export interface ScheduledBlock { block: RunBlock; planned: string; actual: string; end: string; shiftMin: number }

/**
 * Delay cascade (Part A §5.11): a block marked N minutes late pushes itself and every later
 * block by N; delays add up down the run-of-show.
 */
export function schedule(blocks: RunBlock[]): ScheduledBlock[] {
  const sorted = [...blocks].sort((a, b) => (minutesOf(a.start) ?? 0) - (minutesOf(b.start) ?? 0));
  let shift = 0;
  return sorted.map((b) => {
    shift += b.delayMin ?? 0;
    const start = (minutesOf(b.start) ?? 0) + shift;
    return { block: b, planned: b.start, actual: hhmm(start), end: hhmm(start + b.durationMin), shiftMin: shift };
  });
}

/** Who to tell, and what, when a block slips: every later block with a vendor attached. */
export function cascadeNotices(blocks: RunBlock[], blockId: string, minutes: number, vendorLabel: (categoryId: string) => string): { to: string; text: string }[] {
  const before = schedule(blocks);
  const after = schedule(blocks.map((b) => (b.id === blockId ? { ...b, delayMin: (b.delayMin ?? 0) + minutes } : b)));
  const idx = after.findIndex((s) => s.block.id === blockId);
  return after
    .slice(idx)
    .filter((s) => s.block.categoryId)
    .map((s) => {
      const was = before.find((x) => x.block.id === s.block.id)!;
      return { to: vendorLabel(s.block.categoryId!), text: `${s.block.title} moves from ${was.actual} to ${s.actual} (${minutes > 0 ? "+" : ""}${minutes} min).` };
    });
}
