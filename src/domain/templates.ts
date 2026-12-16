import { TEMPLATES, TRADITIONS, templateIdFor } from "./config";
import type { EventTemplate, WeddingEvent, WeddingTemplate } from "./types";
import { addDays } from "./dates";

/** Template ids for a wedding's selected traditions, de-duplicated, generic as fallback. */
export function templatesFor(traditionIds: string[]): WeddingTemplate[] {
  const ids = [...new Set(traditionIds.map(templateIdFor))];
  if (ids.length === 0) ids.push("generic");
  return ids.map((id) => TEMPLATES[id] ?? TEMPLATES.generic);
}

function regionsFor(communityIds: string[]): string[] {
  const regions: string[] = [];
  for (const t of TRADITIONS)
    for (const c of t.communities) if (communityIds.includes(c.id) && c.region) regions.push(c.region);
  return regions;
}

export interface ResolvedEvent extends EventTemplate {
  sourceTemplates: string[];
  ritualDifference?: string;
  startTime?: string;
  endTime?: string;
  blocks?: [string, string, number, string | null][];
  alcoholFree?: boolean;
}

/**
 * Resolve the event list for one or more traditions.
 * - Applies regional overrides (add / hide / rename) per selected community.
 * - For interfaith (2+ templates) merges by event key and flags events that only one tradition has.
 */
const DEFAULT_TIMES: Record<string, [string, string]> = { day: ["11:00", "14:00"], evening: ["18:30", "22:00"], night: ["19:30", "23:30"] };

export function resolveEvents(traditionIds: string[], communityIds: string[]): ResolvedEvent[] {
  const templates = templatesFor(traditionIds);
  const regions = regionsFor(communityIds);
  const merged = new Map<string, ResolvedEvent>();

  for (const tpl of templates) {
    let events: EventTemplate[] = tpl.events.map((e) => ({ ...e }));
    for (const region of regions) {
      const o = tpl.regional[region];
      if (!o) continue;
      if (o.hide) events = events.filter((e) => !o.hide!.includes(e.key));
      if (o.rename) events = events.map((e) => (o.rename![e.key] ? { ...e, name: o.rename![e.key] } : e));
      if (o.add) for (const a of o.add) if (!events.some((e) => e.key === a.key)) events.push({ ...a });
    }
    for (const e of events) {
      const existing = merged.get(e.key);
      if (existing) {
        existing.sourceTemplates.push(tpl.id);
        existing.vendorCategories = [...new Set([...existing.vendorCategories, ...e.vendorCategories])];
        existing.guestsPct = Math.max(existing.guestsPct, e.guestsPct);
      } else {
        const [startTime, endTime] = tpl.times?.[e.key] ?? DEFAULT_TIMES[e.timeOfDay] ?? DEFAULT_TIMES.evening;
        merged.set(e.key, { ...e, sourceTemplates: [tpl.id], startTime, endTime, blocks: tpl.blocks?.[e.key], alcoholFree: tpl.alcoholFree });
      }
    }
  }

  const list = [...merged.values()];
  if (templates.length > 1) {
    for (const e of list) {
      if (e.sourceTemplates.length < templates.length) {
        const from = templates.find((t) => t.id === e.sourceTemplates[0])?.label ?? e.sourceTemplates[0];
        e.ritualDifference = `Only in the ${from} tradition. Discuss with both families whether to include it.`;
      }
    }
  }
  return list.sort((a, b) => a.dayOffset - b.dayOffset);
}

export function mainEventKey(traditionIds: string[]): string {
  return templatesFor(traditionIds)[0].mainEventKey;
}

/** Instantiate concrete events for a wedding from the resolved templates. */
export function buildEvents(opts: {
  weddingId: string;
  traditionIds: string[];
  communityIds: string[];
  weddingCity?: string;
  mainDate?: string;
  peakGuests: number;
  newId: () => string;
}): WeddingEvent[] {
  const alcoholFreeWedding = templatesFor(opts.traditionIds).some((t) => t.alcoholFree);
  return resolveEvents(opts.traditionIds, opts.communityIds).map((t) => {
    const guests = Math.round((opts.peakGuests * t.guestsPct) / 100);
    const food = t.foodDefault === "halal" ? ["non_veg", "halal"] : ["veg"];
    let n = 0;
    return {
      startTime: t.startTime,
      endTime: t.endTime,
      alcohol: !alcoholFreeWedding && t.key === "cocktail",
      blocks: (t.blocks ?? []).map(([title, start, durationMin, categoryId]) => ({ id: `${t.key}_${++n}`, title, start, durationMin, categoryId: categoryId ?? undefined })),
      id: opts.newId(),
      weddingId: opts.weddingId,
      templateKey: t.key,
      name: t.name,
      enabled: t.defaultOn,
      city: opts.weddingCity,
      date: opts.mainDate ? addDays(opts.mainDate, t.dayOffset) : undefined,
      guestsBride: Math.ceil(guests / 2),
      guestsGroom: Math.floor(guests / 2),
      venueType: t.venueType,
      setting: "either",
      timeOfDay: t.timeOfDay,
      food,
      vendorCategories: t.vendorCategories,
      ritualDifference: t.ritualDifference,
    };
  });
}

export function ritualsFor(traditionIds: string[]) {
  return templatesFor(traditionIds).flatMap((t) => t.rituals.map((r) => ({ ...r, templateId: t.id })));
}

export function tipsFor(traditionIds: string[]) {
  return templatesFor(traditionIds).flatMap((t) => t.tips);
}

export function officiantLabel(traditionIds: string[]) {
  return templatesFor(traditionIds).map((t) => t.officiantLabel).join(" / ");
}
