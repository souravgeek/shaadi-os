import { describeAudit } from "@/domain/auditText";
import { isOpen } from "@/domain/leads";
import type { FeedbackItem } from "@/domain/types";
import { BadRequest, NotFound } from "./errors";
import { audit, mutate, newId, nowISO, readDB, track } from "./store";

// ---------------------------------------------------------------- Feedback (Part B §19)
const BLOCKED = /\b(fuck|shit|bitch|bastard|chutiya|madarchod|bhenchod|randi)\b/i;
const recent = new Map<string, number[]>();

export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const hits = (recent.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= max) throw new BadRequest("Too many requests in a short time. Please wait a minute and try again.");
  hits.push(now);
  recent.set(key, hits);
}

export function submitFeedback(input: Partial<FeedbackItem>, ctx: { route?: string; lang?: string; weddingId?: string }) {
  const message = (input.message ?? "").trim();
  if (message.length < 5) throw new BadRequest("Tell us a little more (at least a few words)");
  if (message.length > 2000) throw new BadRequest("Please keep it under 2,000 characters");
  const type = (["idea", "problem", "confusing", "compliment", "tradition"] as const).includes(input.type as FeedbackItem["type"]) ? (input.type as FeedbackItem["type"]) : "idea";
  return mutate((db) => {
    const item: FeedbackItem = {
      id: newId("fb"),
      type,
      area: (input.area ?? "general").slice(0, 40),
      message,
      route: ctx.route?.slice(0, 120),
      lang: ctx.lang,
      weddingId: ctx.weddingId,
      contact: input.contact?.trim().slice(0, 120) || undefined,
      status: "new",
      public: false, // ideas go on the public board only after a moderator approves them
      votes: 0,
      createdAt: nowISO(),
    };
    if (BLOCKED.test(message)) item.status = "not_now";
    db.feedback.push(item);
    track(db, "feedback_submitted", { type, area: item.area }, ctx.weddingId);
    return { id: item.id };
  });
}

export function publicIdeas() {
  return readDB()
    .feedback.filter((f) => f.public)
    .sort((a, b) => b.votes - a.votes || b.createdAt.localeCompare(a.createdAt))
    .map(({ contact: _c, weddingId: _w, route: _r, ...f }) => f);
}

export function voteIdea(id: string) {
  return mutate((db) => {
    const f = db.feedback.find((x) => x.id === id && x.public);
    if (!f) throw new NotFound("Idea not found");
    f.votes += 1;
    return { votes: f.votes };
  });
}

export function triageFeedback(id: string, patch: Partial<Pick<FeedbackItem, "status" | "public" | "reply">>) {
  return mutate((db) => {
    const f = db.feedback.find((x) => x.id === id);
    if (!f) throw new NotFound("Feedback not found");
    if (patch.status) f.status = patch.status;
    if (patch.public !== undefined) f.public = patch.public;
    if (patch.reply !== undefined) f.reply = patch.reply.slice(0, 1000);
    audit(db, { actor: "admin", action: "feedback_triage", entity: "feedback", entityId: id, detail: patch.status });
    return f;
  });
}

// ---------------------------------------------------------------- Admin (Part A §2.6, Part B §18.3)
/**
 * "demo" mode (opened from the Demo panel) sees sample weddings only, and never contact details
 * from feedback. "real" mode (ADMIN_KEY) sees every wedding, with phone numbers masked.
 */
export function adminOverview(mode: "real" | "demo", sinceDays = 30) {
  const db = readDB();
  const inScope = new Set(db.weddings.filter((w) => mode === "real" || w.isDemo).map((w) => w.id));
  const scoped = <T extends { weddingId?: string }>(rows: T[]) => rows.filter((r) => r.weddingId && inScope.has(r.weddingId));
  const now = nowISO();
  const since = new Date(Date.now() - sinceDays * 86_400_000).toISOString();
  const prevSince = new Date(Date.now() - 2 * sinceDays * 86_400_000).toISOString();
  const leads = scoped(db.leads);
  const bookings = scoped(db.bookings);
  const payments = scoped(db.paymentRequests);
  const released = payments.filter((p) => p.payout);
  const analytics = db.analytics.filter((a) => mode === "real" || a.demo);
  const count = (name: string, from = since, to = now) => analytics.filter((a) => a.name === name && a.at >= from && a.at < to).length;
  const weddingsWith = (name: string) => new Set(analytics.filter((a) => a.name === name && a.weddingId).map((a) => a.weddingId!));
  const realWeddings = db.weddings.filter((w) => !w.isDemo);

  // Funnel (Part B §18.3): distinct weddings reaching each step.
  const started = weddingsWith("onboarding_started");
  const funnel = [
    ["Started onboarding", started.size],
    ["Finished onboarding", weddingsWith("onboarding_completed").size],
    ["Edited an event", new Set([...weddingsWith("event_toggled"), ...weddingsWith("event_added")]).size],
    ["Contacted a vendor", new Set([...weddingsWith("lead_shared"), ...weddingsWith("listing_shortlisted")]).size],
    ["Added guests", weddingsWith("guests_imported").size],
    ["First RSVP", weddingsWith("rsvp_received").size],
  ] as [string, number][];

  // Activation: within 7 days, onboarding done plus two of: 10 guests, a lead, a finalized vendor, a family member invited.
  const activated = realWeddings.filter((w) => {
    const until = new Date(new Date(w.createdAt).getTime() + 7 * 86_400_000).toISOString();
    const ev = db.analytics.filter((a) => a.weddingId === w.id && a.at <= until);
    if (!ev.some((a) => a.name === "onboarding_completed")) return false;
    const guests = db.guests.filter((g) => g.weddingId === w.id).length >= 10;
    const n = [guests, ev.some((a) => a.name === "lead_shared" || a.name === "listing_shortlisted"), ev.some((a) => a.name === "vendor_finalized"), ev.some((a) => a.name === "family_member_invited")].filter(Boolean).length;
    return n >= 2;
  }).length;

  const responses = analytics.filter((a) => a.name === "lead_responded" && typeof a.props.minutes === "number").map((a) => a.props.minutes as number);
  const couple = (id?: string) => {
    const w = db.weddings.find((x) => x.id === id);
    return w ? `${w.coupleNames.bride} & ${w.coupleNames.groom}` : undefined;
  };
  const users = db.weddings
    .filter((w) => inScope.has(w.id))
    .map((w) => {
      const last = db.audit.filter((a) => a.weddingId === w.id).slice(-1)[0]?.at ?? w.createdAt;
      const events = db.events.filter((e) => e.weddingId === w.id && e.enabled);
      return {
        id: w.id,
        couple: `${w.coupleNames.bride} & ${w.coupleNames.groom}`,
        demo: !!w.isDemo,
        createdAt: w.createdAt,
        lastActive: last,
        city: w.weddingCity,
        tradition: w.traditionIds.join(" + "),
        date: w.mainDate,
        budgetBand: w.totalBudget < 2_000_000 ? "under ₹20 L" : w.totalBudget < 5_000_000 ? "₹20–50 L" : "₹50 L+",
        guests: db.guests.filter((g) => g.weddingId === w.id).length,
        step: w.onboardingStep >= 10 ? "Done" : `Step ${w.onboardingStep}`,
        events: events.length,
        finalized: db.decisions.filter((d) => d.weddingId === w.id && d.decision === "yes").length + db.bookings.filter((b) => b.weddingId === w.id).length,
        members: db.contacts.filter((c) => c.weddingId === w.id && c.joinedAt).length,
        feedback: db.feedback.filter((f) => f.weddingId === w.id).length,
        timeline: db.audit.filter((a) => a.weddingId === w.id).slice(-12).reverse().map((a) => ({ at: a.at, text: describeAudit(a) })),
      };
    })
    .sort((a, b) => b.lastActive.localeCompare(a.lastActive));

  const feedback = db.feedback
    .filter((f) => mode === "real" || f.public || (f.weddingId && inScope.has(f.weddingId)))
    .map((f) => (mode === "real" ? f : { ...f, contact: f.contact ? "hidden in demo admin" : undefined }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    mode,
    cards: {
      accounts: { total: db.users.length, now: db.users.filter((u) => u.createdAt >= since).length, phone: db.users.filter((u) => u.phone).length, google: db.users.filter((u) => u.googleSub).length },
      newWeddings: { now: realWeddings.filter((w) => w.createdAt >= since).length, prev: realWeddings.filter((w) => w.createdAt >= prevSince && w.createdAt < since).length },
      activeWeddings: new Set(db.audit.filter((a) => a.at >= new Date(Date.now() - 7 * 86_400_000).toISOString() && a.weddingId && inScope.has(a.weddingId)).map((a) => a.weddingId)).size,
      onboardingCompletion: started.size ? Math.round((weddingsWith("onboarding_completed").size / started.size) * 100) : 0,
      activated,
      leads: { now: count("lead_shared"), prev: count("lead_shared", prevSince, since) },
      rsvps: count("rsvp_received"),
      aiCalls: count("ai_campaign_started"),
      feedback: { now: count("feedback_submitted"), prev: count("feedback_submitted", prevSince, since) },
    },
    marketplace: {
      vendors: db.vendors.length,
      verified: db.vendors.filter((v) => v.verified).length,
      leads: leads.length,
      bookings: bookings.length,
      gmvTest: bookings.filter((b) => b.status !== "cancelled").reduce((s, b) => s + b.contractAmount, 0),
      takeTest: released.reduce((s, p) => s + p.payout!.commission + p.payout!.fee, 0),
      disputeRate: payments.filter((p) => p.payment).length ? Math.round((payments.filter((p) => p.history.some((h) => h.to === "disputed")).length / payments.filter((p) => p.payment).length) * 100) : 0,
      leadToBooked: leads.length ? Math.round((leads.filter((l) => l.status === "booked").length / leads.length) * 100) : 0,
      avgResponseMin: responses.length ? Math.round(responses.reduce((a, b) => a + b, 0) / responses.length) : undefined,
      slaBreaches: leads.filter((l) => isOpen(l) && (l.status === "sent" || l.status === "seen") && now > l.slaDueAt).length,
    },
    funnel,
    pendingVerification: db.vendors.filter((v) => !v.verified),
    disputes: payments.filter((p) => p.status === "disputed").map((p) => ({ ...p, vendorName: db.vendors.find((v) => v.id === p.vendorId)?.name, couple: couple(p.weddingId) })),
    payments: payments.slice(-40).reverse().map((p) => ({ ...p, vendorName: db.vendors.find((v) => v.id === p.vendorId)?.name, couple: couple(p.weddingId) })),
    audit: db.audit
      .filter((a) => a.weddingId ? inScope.has(a.weddingId) : mode === "real")
      .slice(-60)
      .reverse()
      .map((a) => ({ ...a, text: describeAudit(a, couple(a.weddingId)) })),
    users,
    feedback,
    listings: db.listings.filter((l) => inScope.has(l.weddingId)),
    featureUsage: Object.entries(analytics.filter((a) => a.at >= since).reduce<Record<string, number>>((m, a) => ((m[a.name] = (m[a.name] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]),
  };
}
