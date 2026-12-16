/** Each ceremony keeps its colour on cards, the timeline spine and calendar dots (Part A §3.2). */
const MAP: Record<string, string> = {
  haldi: "var(--color-ev-haldi)", pithi: "var(--color-ev-haldi)", manjha: "var(--color-ev-haldi)", gaye_holud: "var(--color-ev-haldi)", pellikuthuru: "var(--color-ev-haldi)",
  mehendi: "var(--color-ev-mehendi)",
  sangeet: "var(--color-ev-sangeet)", dholki: "var(--color-ev-sangeet)", garba: "var(--color-ev-sangeet)", cocktail: "var(--color-ev-sangeet)",
  nikah: "var(--color-ev-nikah)", milad: "var(--color-ev-nikah)",
  walima: "var(--color-ev-walima)",
  reception: "var(--color-ev-reception)", bou_bhaat: "var(--color-ev-reception)",
  vivah: "var(--color-ev-vivah)", pheras: "var(--color-ev-vivah)",
};
export const eventColor = (key?: string) => (key && MAP[key]) || "var(--color-ev-other)";
