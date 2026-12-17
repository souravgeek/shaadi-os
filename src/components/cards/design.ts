import { fmtDate } from "@/lib/format";

export const themes = {
  Rose: { paper: "#fff3e5", ink: "#73233b", gold: "#ad7137", bloom: "#bd5261", leaf: "#61765b" },
  Peacock: { paper: "#073f43", ink: "#fff4d8", gold: "#e8be76", bloom: "#ed896a", leaf: "#61a69a" },
  Marigold: { paper: "#fff7cd", ink: "#713317", gold: "#ae581e", bloom: "#ec8a11", leaf: "#728048" },
};

export const formats = ["Invitation", "Save the date", "Thank you", "Custom"] as const;
export type Format = typeof formats[number];
export type Occasion = { id: string; name: string; date: string; time: string; venue: string };

export function initialCard(kind: Format, event: Occasion, names: string) {
  const details = kind === "Invitation" || kind === "Save the date";
  return {
    theme: "Rose" as keyof typeof themes,
    title: kind === "Invitation" ? "You’re invited" : kind === "Custom" ? "With love" : kind,
    names,
    message: {
      Invitation: "Together with our families, we invite you to celebrate with us.",
      "Save the date": "We’re getting married! Formal invitation to follow.",
      "Thank you": "Your love and blessings made our day unforgettable.",
      Custom: "",
    }[kind],
    event: details ? event.name : "",
    date: details ? event.date : "",
    time: kind === "Invitation" ? event.time : "",
    venue: details ? event.venue : "",
    note: "",
  };
}
export type Card = ReturnType<typeof initialCard>;

export function cardLines(card: Card) {
  const { title, names, message, event, date, time, venue, note } = card;
  const when = [date && fmtDate(date, { day: "numeric", month: "long", year: "numeric" }), time].filter(Boolean).join("  ·  ");
  return { title, names, message, event, when, venue, note };
}

export function wrap(text: string, fits: (line: string) => boolean) {
  const lines: string[] = [];
  for (const paragraph of text.trim().split("\n")) {
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      if (line && !fits(line + " " + word)) {
        lines.push(line);
        line = "";
      }
      line = line ? line + " " + word : word;
    }
    if (line) lines.push(line);
  }
  return lines;
}
