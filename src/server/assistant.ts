import { AsyncLocalStorage } from "node:async_hooks";
import Anthropic from "@anthropic-ai/sdk";
import { categoryById, cityLabel, VENDOR_CATEGORIES } from "@/domain/config";
import { bucketForCategory, plannedAmount } from "@/domain/budget";
import { ritualsFor, tipsFor, resolveEvents } from "@/domain/templates";
import { audit, mutate } from "./store";
import { inrShort } from "@/lib/format";
import { addTask, createLead, getVendor, searchVendors, weddingState } from "./services";
import type { Viewer } from "./access";

/**
 * Smart assistant (brief §8, §11). Single orchestrator with tools over platform services.
 * Guardrails:
 *  - vendor prices/availability only come from search_vendors (never invented);
 *  - tools with side effects (create_lead, create_task) are PROPOSED, never executed here:
 *    the UI shows a confirm button and the user executes them;
 *  - every tool call is written to the audit log.
 * Without API credentials the assistant falls back to a rule-based demo responder.
 */

const MODEL = "claude-opus-5-5";

export type ChatTurn = { role: "user" | "assistant"; content: string };
export type ProposedAction =
  | { tool: "create_lead"; label: string; input: { vendorId: string; notes?: string; callbackWindow?: string } }
  | { tool: "create_task"; label: string; input: { title: string; dueDate?: string } };
export interface AssistantReply {
  text: string;
  actions: ProposedAction[];
  sources: string[];
  mode: "llm" | "demo";
}

const SYSTEM = `You are the Taiyaari planning assistant. You help a busy Indian couple plan and run their wedding.

How to work:
- Call get_wedding_state before giving advice that depends on their plan (budget, dates, what's booked).
- Never state a vendor's price, availability or rating unless it came from search_vendors in this conversation. If you haven't searched, search.
- create_lead and create_task do NOT execute. They show the couple a confirm button. Say clearly that the couple needs to confirm, and never say a lead was shared or a task was created.
- For rituals and customs, call explain_ritual and answer for the traditions the couple selected. Don't assume religious practice beyond their selection; where families differ, say so and offer options.
- Parse free-text requirements ("vegan menu and eco decor within 3 lakh in Hyderabad") into search_vendors filters and explain the tradeoffs.
- Reply in the user's language, including Hinglish. Keep answers short and practical, use ₹ with lakh/crore, and end with the single most useful next step.
- If the user seems distressed, or you're not confident, suggest they contact Taiyaari support (a human) and say why.
- Contract reviews are not legal advice; say so when you review one.`;

const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "get_wedding_state",
    description: "Current plan: couple, tradition, city, date, days to go, budget by category (planned/committed/paid), finalized and pending vendor categories, open leads, upcoming payments, RSVP counts and top risks.",
    input_schema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "search_vendors",
    description: "Search verified vendors in the platform database. Returns real listings with all-in price estimates (incl. GST) for the given guest count. The only source of vendor prices and availability.",
    input_schema: {
      type: "object",
      properties: {
        category: { type: "string", enum: VENDOR_CATEGORIES.map((c) => c.id), description: "Vendor category id" },
        city: { type: "string", description: "City id such as delhi, gurgaon, mumbai, hyderabad, udaipur. Defaults to the wedding city." },
        max_budget_inr: { type: "integer", description: "Maximum all-in budget in rupees" },
        guests: { type: "integer", description: "Guest count used for per-plate pricing" },
        date: { type: "string", description: "YYYY-MM-DD; only vendors free that day" },
        food: { type: "string", enum: ["halal", "jain"], description: "Caterer requirement" },
        style: { type: "string", enum: ["traditional", "modern", "minimal", "royal"] },
        keywords: { type: "string", description: "Free-text match on name/description (e.g. eco)" },
      },
      required: ["category"],
    },
  },
  {
    name: "explain_ritual",
    description: "Look up rituals, samagri/arrangement items, events and tips from the curated knowledge base for the couple's selected traditions.",
    input_schema: { type: "object", properties: { query: { type: "string", description: "Ritual or event name, e.g. Saptapadi, Nikah, Haldi" } }, required: ["query"] },
  },
  {
    name: "create_lead",
    description: "PROPOSE sharing the couple's contact with a vendor so the vendor calls back. Shows a confirm button; nothing is sent until the couple confirms.",
    input_schema: {
      type: "object",
      properties: {
        vendor_id: { type: "string", description: "Vendor id from search_vendors" },
        notes: { type: "string", description: "Requirements to pass to the vendor" },
        callback_window: { type: "string", description: "e.g. Weekdays 6–9 PM" },
      },
      required: ["vendor_id"],
    },
  },
  {
    name: "create_task",
    description: "PROPOSE adding a checklist task. Shows a confirm button; nothing is created until the couple confirms.",
    input_schema: { type: "object", properties: { title: { type: "string" }, due_date: { type: "string", description: "YYYY-MM-DD" } }, required: ["title"] },
  },
];

// ---------------------------------------------------------------- tool implementations
const moneyHidden = new AsyncLocalStorage<boolean>();
function stateSummary(weddingId: string) {
  const s = weddingState(weddingId);
  const out = {
    couple: `${s.wedding.coupleNames.bride} & ${s.wedding.coupleNames.groom}`,
    traditions: s.wedding.traditionIds,
    communities: s.wedding.communityIds,
    city: s.wedding.weddingCity,
    mainDate: s.wedding.mainDate,
    daysToGo: s.daysToGo,
    peakGuests: s.peakGuests,
    preferences: s.wedding.preferences,
    events: s.events.filter((e) => e.enabled).map((e) => ({ name: e.name, date: e.date, city: e.city, guests: e.guestsBride + e.guestsGroom, food: e.food })),
    budget: {
      total: s.wedding.totalBudget,
      committed: s.budget.totals.committed,
      paid: s.budget.totals.paid,
      byCategory: s.budget.lines.filter((l) => l.planned || l.committed).map((l) => ({ bucket: l.bucket, planned: l.planned, committed: l.committed, paid: l.paid, status: l.status })),
    },
    progressPct: s.progress.pct,
    finalized: s.progress.finalized,
    pending: s.progress.pending,
    openLeads: s.leads.filter((l) => l.status !== "booked" && l.status !== "lost").map((l) => ({ vendor: l.vendor?.name, category: l.categoryId, status: l.status })),
    paymentsWaiting: s.upcomingPayments.map((p) => ({ vendor: p.vendor?.name, amount: p.amount, status: p.status })),
    risks: s.suggestions.slice(0, 6).map((x) => x.title),
  };
  if (!moneyHidden.getStore()) return out;
  // Family collaborators don't see amounts; the assistant must not reveal them either.
  const { budget: _b, paymentsWaiting: _p, ...rest } = out;
  return { ...rest, risks: rest.risks.filter((r) => !/₹|budget|payment|over plan/i.test(r)), note: "This person is a family collaborator: never mention budget amounts, prices, payments or quotes." };
}

function runSearch(weddingId: string, input: Record<string, unknown>) {
  const s = weddingState(weddingId);
  if (moneyHidden.getStore()) return { category: categoryById(String(input.category))?.label, total: 0, vendors: [], note: "This person is a family collaborator and doesn't see prices. Tell them the couple handles vendor search and quotes; they can see finalized vendors on the Vendors page." };
  // Sample vendors exist only in demo weddings; never present them to a real couple as real.
  if (!s.wedding.isDemo) return { category: categoryById(String(input.category))?.label, total: 0, vendors: [], note: "This is a real wedding. The platform has no partner vendors in this area yet; tell the user to use the Vendors page, which searches real businesses near their pincode, or to add a vendor they already know. Never invent vendors, prices or availability." };
  const category = String(input.category);
  const guests = Number(input.guests) || s.peakGuests || 200;
  const r = searchVendors({
    category,
    city: (input.city as string) || s.wedding.weddingCity,
    maxPrice: input.max_budget_inr ? Number(input.max_budget_inr) : undefined,
    guests,
    date: input.date as string | undefined,
    food: input.food as string | undefined,
    style: input.style as string | undefined,
    q: input.keywords as string | undefined,
    verifiedOnly: true,
    budget: plannedAmount(s.wedding.totalBudget, s.wedding.budgetSplit[bucketForCategory(category)] ?? 0),
  });
  return {
    category: categoryById(category)?.label,
    total: r.total,
    cityFallback: r.cityFallback,
    guestsAssumed: guests,
    vendors: r.vendors.slice(0, 5).map((v) => ({
      id: v.id,
      name: v.name,
      city: cityLabel(v.city),
      rating: v.rating,
      reviews: v.reviewCount,
      estimateMinINR: v.estimate.min,
      estimateMaxINR: v.estimate.max,
      estimateNote: v.estimate.note,
      styles: v.styles,
      highlights: v.attrs,
      respondsInHours: v.responseHours,
    })),
  };
}

function runRitual(weddingId: string, query: string) {
  const s = weddingState(weddingId);
  const q = query.toLowerCase();
  const events = resolveEvents(s.wedding.traditionIds, s.wedding.communityIds);
  const rituals = ritualsFor(s.wedding.traditionIds).filter((r) => r.item.toLowerCase().includes(q) || r.eventKey.includes(q) || events.find((e) => e.key === r.eventKey)?.name.toLowerCase().includes(q));
  const tips = tipsFor(s.wedding.traditionIds).filter((t) => t.toLowerCase().includes(q));
  return {
    traditions: s.wedding.traditionIds,
    matchingEvents: events.filter((e) => e.name.toLowerCase().includes(q) || e.key.includes(q)).map((e) => ({ name: e.name, dayOffsetFromMainDay: e.dayOffset, typicalVendors: e.vendorCategories })),
    items: rituals,
    tips: tips.length ? tips : tipsFor(s.wedding.traditionIds),
    note: rituals.length ? undefined : "No curated entry matched; answer from general knowledge, flag that customs vary by family, and suggest confirming with their pandit/maulvi.",
  };
}

function executeTool(weddingId: string, name: string, input: Record<string, unknown>, actions: ProposedAction[], sources: string[]): string {
  mutate((db) => audit(db, { weddingId, actor: "ai", action: `tool:${name}`, entity: "assistant", entityId: weddingId, detail: JSON.stringify(input).slice(0, 200) }));
  switch (name) {
    case "get_wedding_state":
      sources.push("Your wedding plan");
      return JSON.stringify(stateSummary(weddingId));
    case "search_vendors": {
      const r = runSearch(weddingId, input);
      sources.push(`Vendor search: ${r.category} (${r.total} results)`);
      return JSON.stringify(r);
    }
    case "explain_ritual":
      sources.push("Taiyaari ritual guide");
      return JSON.stringify(runRitual(weddingId, String(input.query ?? "")));
    case "create_lead": {
      const id = String(input.vendor_id ?? "");
      let vendorName: string;
      try {
        vendorName = getVendor(id).name;
      } catch {
        return JSON.stringify({ error: `Unknown vendor_id ${id}. Use an id from search_vendors.` });
      }
      actions.push({ tool: "create_lead", label: `Share contact with ${vendorName}`, input: { vendorId: id, notes: input.notes as string | undefined, callbackWindow: input.callback_window as string | undefined } });
      return JSON.stringify({ status: "awaiting_user_confirmation", vendor: vendorName });
    }
    case "create_task": {
      const title = String(input.title ?? "").trim();
      if (!title) return JSON.stringify({ error: "title is required" });
      actions.push({ tool: "create_task", label: `Add task: ${title}`, input: { title, dueDate: input.due_date as string | undefined } });
      return JSON.stringify({ status: "awaiting_user_confirmation", title });
    }
    default:
      return JSON.stringify({ error: `Unknown tool ${name}` });
  }
}

// ---------------------------------------------------------------- LLM loop
function hasCredentials() {
  return !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE || process.env.SHAADI_ASSISTANT === "llm");
}

export async function askAssistant(weddingId: string, history: ChatTurn[], page?: string, opts: { hideMoney?: boolean } = {}): Promise<AssistantReply> {
  return moneyHidden.run(!!opts.hideMoney, () => respond(weddingId, history, page));
}

async function respond(weddingId: string, history: ChatTurn[], page?: string): Promise<AssistantReply> {
  if (!history.length || history[history.length - 1].role !== "user") throw new Error("Last turn must be from the user");
  // Page context (Part A §10): the assistant knows which screen the question came from.
  if (page) history = [...history.slice(0, -1), { role: "user", content: `[The user is on the ${page} screen]\n${history[history.length - 1].content}` }];
  if (process.env.SHAADI_ASSISTANT === "demo" || !hasCredentials()) return demoAssistant(weddingId, history[history.length - 1].content);
  try {
    return await llmAssistant(weddingId, history);
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
      console.warn("Assistant: no valid Anthropic credentials, using demo responder");
    } else if (e instanceof Anthropic.RateLimitError) {
      console.warn("Assistant: rate limited, using demo responder");
    } else if (e instanceof Anthropic.APIError) {
      console.error(`Assistant API error ${e.status}:`, e.message);
    } else {
      console.error("Assistant error:", e);
    }
    const r = demoAssistant(weddingId, history[history.length - 1].content);
    return { ...r, text: `${r.text}\n\n_(The AI model is unavailable right now, so this is a basic answer.)_` };
  }
}

async function llmAssistant(weddingId: string, history: ChatTurn[]): Promise<AssistantReply> {
  const client = new Anthropic();
  const actions: ProposedAction[] = [];
  const sources: string[] = [];
  // Only plain text is kept between turns; within a turn the full content (incl. thinking blocks) is replayed unchanged.
  const messages: Anthropic.Beta.BetaMessageParam[] = history.slice(-12).map((t) => ({ role: t.role, content: t.content }));
  if (messages[0]?.role !== "user") messages.shift();

  for (let i = 0; i < 6; i++) {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      cache_control: { type: "ephemeral" },
      system: SYSTEM,
      tools: TOOLS,
      messages,
    });

    if (response.stop_reason === "refusal") {
      return { text: "I can't help with that one. For anything urgent, contact Taiyaari support.", actions, sources, mode: "llm" };
    }
    const text = response.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
    if (response.stop_reason !== "tool_use" && response.stop_reason !== "pause_turn") {
      return { text: text || "Done.", actions, sources: [...new Set(sources)], mode: "llm" };
    }
    messages.push({ role: "assistant", content: response.content });
    if (response.stop_reason === "pause_turn") continue;

    const results: Anthropic.Beta.BetaToolResultBlockParam[] = response.content
      .filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use")
      .map((b) => {
        try {
          return { type: "tool_result" as const, tool_use_id: b.id, content: executeTool(weddingId, b.name, (b.input ?? {}) as Record<string, unknown>, actions, sources) };
        } catch (err) {
          return { type: "tool_result" as const, tool_use_id: b.id, content: (err as Error).message, is_error: true };
        }
      });
    messages.push({ role: "user", content: results });
  }
  return { text: "That took more steps than expected. Could you narrow the question?", actions, sources, mode: "llm" };
}

// ---------------------------------------------------------------- demo responder (no LLM)
const CATEGORY_WORDS: [RegExp, string][] = [
  [/venue|hall|banquet|lawn|palace/, "venue"],
  [/cater|food|menu|khana/, "caterer"],
  [/decor|flower|mandap/, "decorator"],
  [/photo|video|shoot/, "photographer"],
  [/pandit|maulvi|qazi|priest/, "officiant"],
  [/makeup|mua/, "makeup"],
  [/mehendi|henna/, "mehendi"],
  [/\bdj\b|sound|music/, "dj_sound"],
  [/hotel|stay|room/, "guest_stay"],
];

function parseBudget(text: string): number | undefined {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(lakh|lac|l\b|crore|cr|k)/i);
  if (!m) return undefined;
  const n = parseFloat(m[1]);
  const unit = m[2].toLowerCase();
  return Math.round(unit.startsWith("c") ? n * 1e7 : unit === "k" ? n * 1e3 : n * 1e5);
}

export function demoAssistant(weddingId: string, rawMessage: string): AssistantReply {
  const message = rawMessage.replace(/^\[The user is on the [^\]]+ screen\]\n/, "");
  if (moneyHidden.getStore() && /budget|cost|price|lakh|₹|pay|quote|cater|venue|vendor|decor|photo/i.test(message))
    return { text: "The couple looks after vendors, quotes and money. I can help with your tasks, your guests, the events you're part of, and what rituals need.", actions: [], sources: ["Your role in this plan"], mode: "demo" };
  const q = message.toLowerCase();
  const actions: ProposedAction[] = [];
  const sources: string[] = [];
  const s = stateSummary(weddingId);
  const cat = CATEGORY_WORDS.find(([re]) => re.test(q))?.[1];

  if (cat && /find|show|search|suggest|need|want|under|within|book|dhundo|chahiye/.test(q)) {
    const max = parseBudget(q);
    const city = ["delhi", "gurgaon", "noida", "mumbai", "bangalore", "hyderabad", "kolkata", "jaipur", "udaipur"].find((c) => q.includes(c));
    const r = runSearch(weddingId, { category: cat, max_budget_inr: max, city, food: /halal/.test(q) ? "halal" : /jain/.test(q) ? "jain" : undefined });
    sources.push(`Vendor search: ${r.category} (${r.total} results)`);
    if (!r.vendors.length) return { text: `I couldn't find a verified ${r.category?.toLowerCase()} matching that${max ? ` under ₹${(max / 1e5).toFixed(1)} L` : ""}. Try a higher budget or another city.`, actions, sources, mode: "demo" };
    const top = r.vendors[0];
    actions.push({ tool: "create_lead", label: `Share contact with ${top.name}`, input: { vendorId: top.id } });
    return {
      text: `Here are the top verified ${r.category?.toLowerCase()} options for ${r.guestsAssumed} guests${max ? ` within ₹${(max / 1e5).toFixed(1)} L` : ""}:\n\n${r.vendors.map((v, i) => `${i + 1}. **${v.name}** (${v.city}): ★${v.rating}, ${inrShort(v.estimateMinINR)}–${inrShort(v.estimateMaxINR)} all-in`).join("\n")}\n\nWant me to share your contact with ${top.name}? Confirm below.`,
      actions,
      sources,
      mode: "demo",
    };
  }

  if (/what|explain|kya|meaning|need for|samagri|ritual|how does/.test(q)) {
    const word = q.match(/(saptapadi|kanyadaan|pheras?|haldi|mehendi|sangeet|nikah|walima|mehr|rukhsati|milad|vidaai|roka|manjha|baraat|griha pravesh)/)?.[1];
    if (word) {
      const r = runRitual(weddingId, word.replace(/s$/, ""));
      sources.push("Taiyaari ritual guide");
      const items = r.items.map((i) => `• ${i.item}`).join("\n");
      return {
        text: `**${word[0].toUpperCase() + word.slice(1)}**: ${r.matchingEvents[0] ? `part of your ${r.matchingEvents[0].name} event. ` : ""}${items ? `What you'll need:\n${items}` : "I don't have a curated list for this yet."}\n\n${r.tips[0] ?? ""}\n\nCustoms vary by family; confirm the details with your officiant.`,
        actions,
        sources,
        mode: "demo",
      };
    }
  }

  if (/task|remind|todo|add/.test(q) && !cat) {
    const title = message.replace(/^(please\s+)?(add|create)\s+(a\s+)?(task|reminder|todo)\s*(to|:)?\s*/i, "").trim() || message;
    actions.push({ tool: "create_task", label: `Add task: ${title}`, input: { title } });
    return { text: `I can add "${title}" to your checklist. Confirm below.`, actions, sources: ["Your wedding plan"], mode: "demo" };
  }

  sources.push("Your wedding plan");
  return {
    text: `You're ${s.progressPct}% done with vendors and ${s.daysToGo ?? "?"} days out. ${"budget" in s && s.budget.committed ? `₹${(s.budget.committed / 1e5).toFixed(1)} L of ₹${(s.budget.total / 1e5).toFixed(1)} L is committed.` : ""}\n\nWhat I'd focus on next:\n${s.risks.slice(0, 3).map((r) => `• ${r}`).join("\n") || "• Nothing urgent. Nice work!"}\n\nTry asking: "find a caterer under 8 lakh", "what do we need for Saptapadi?" or "add a task to book the ghodi".`,
    actions,
    sources,
    mode: "demo",
  };
}

/** Execute a proposed action after explicit user confirmation. */
export function confirmAction(weddingId: string, action: ProposedAction, viewer?: Viewer) {
  if (action.tool === "create_lead") {
    const s = weddingState(weddingId);
    const v = getVendor(action.input.vendorId);
    const planned = plannedAmount(s.wedding.totalBudget, s.wedding.budgetSplit[bucketForCategory(v.categoryId)] ?? 0);
    return createLead({
      weddingId,
      vendorId: v.id,
      eventIds: s.events.filter((e) => e.enabled && e.vendorCategories.includes(v.categoryId)).map((e) => e.id),
      date: s.wedding.mainDate && !v.blockedDates.includes(s.wedding.mainDate) ? s.wedding.mainDate : undefined,
      guestCount: s.peakGuests,
      budgetMin: Math.round(planned * 0.8),
      budgetMax: planned,
      notes: action.input.notes ? `${action.input.notes} (via assistant)` : "Shared via the Taiyaari assistant",
      callbackWindow: action.input.callbackWindow,
      consent: true,
    }, viewer);
  }
  return addTask(weddingId, action.input, viewer);
}
