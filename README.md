# Shaadi OS: prototype

A planning and execution workspace for Indian weddings, plus a two-sided vendor marketplace.
Couples get a plan built from their tradition, budget and dates, verified vendors who call them
back, a budget tracker, guest RSVPs and payments that are held until each milestone is delivered.
Vendors get qualified leads (budget, date, city and guest count attached) and transparent payouts.

Prototype scope: full templates for **Hindu** and **Muslim** weddings. Every other tradition in
the taxonomy runs on a generic template plus custom events.

```bash
npm install
npm run dev        # http://localhost:3000, seeds demo data on first request
npm test           # domain + end-to-end journey tests
```

See [docs/setup.md](docs/setup.md) for the environment guide and [docs/admin-guide.md](docs/admin-guide.md) for operations.

## What to click through

1. **Landing (`/`)**: two seeded weddings: *Ananya & Rohan* (Punjabi Hindu, Gurgaon, about 4 months out, mid-planning) and *Zoya & Arman* (Hyderabadi Muslim, nothing booked yet). Or press **Start planning** to run the 9-step onboarding.
2. **Dashboard**: progress ring, budget bar, countdown, Done / Next / At risk, suggestions with Act / Snooze / Dismiss, payments due, RSVPs, and per-event cards.
3. **Vendors**: every category has the "already finalized?" bar, discovery with filters and compare (up to 3), and **Share my contact**, which creates a lead with consent, a callback window and routing to the right family member.
4. **⚡ Simulate vendor replies** moves leads Sent → Seen → Called → Quote. Accept a quote to create a booking with 30/50/20 milestones; this also blocks the vendor's date.
5. **Vendor portal** (top bar): sign in as the vendor to see the lead inbox with its 24-hour response timer, accept the lead, call through a masked number, build a quote, and request a milestone payment.
6. **Budget**: switch the top-bar role to *Primary contact* and try to approve a payment over ₹1 L (blocked), then switch to *Couple*: approve → pay (UPI/card/netbanking/EMI) → money held → confirm delivery → released to the vendor, with commission shown. Also: two-family settlement and a CSV ledger.
7. **Guests**: guests × events matrix (per guest or per family), CSV import, and the **AI RSVP call campaign** (test call required first, call-window and do-not-call rules) with transcripts and outcomes written back to the matrix.
8. **Checklist**: tasks worked back from the wedding date (compressed proportionally for couples planning late), dependencies, owners, and rituals and samagri with buy-by dates.
9. **✨ Assistant**: knows the wedding plan; searches vendors, explains rituals, proposes leads and tasks that you confirm.
10. **Admin**: verification queue, dispute resolution, GMV and take, lead SLA breaches, audit log.

## Architecture

```
config/                  all tradition, event, ritual, checklist, city and category content (JSON, no code)
src/domain/              framework-free business logic (budget, progress, payments state machine,
                         leads, guests matrix, checklist, suggestions, templates, date insight)
src/server/services.ts   use-cases over the store (one function per API operation / AI tool)
src/server/store.ts      JSON-file persistence (.data/db.json), the swap point for Postgres
src/server/assistant.ts  Claude tool-use orchestrator + offline demo responder
src/app/api/**           thin route handlers (docs/02-api-spec.md)
src/app/**               Next.js App Router screens (server components + small client islands)
tests/                   vitest: budget, progress, payments, guests, templates/leads/checklist, journey
```

Design docs, written before the UI per the brief: [assumptions](docs/00-assumptions.md) ·
[data model](docs/01-data-model.md) · [API spec](docs/02-api-spec.md) · [screen flows](docs/03-screen-flows.md).

## Adding a tradition or region without code

* New community → add a node to `config/taxonomy.json` (optionally with a `region`).
* Regional events → add `regional.<region>` with `add` / `hide` / `rename` in that tradition's template.
* New full template → add `config/templates/<id>.json` and register it in `src/domain/config.ts` (one line).

## Built vs designed

| Built (working in the demo) | Designed, not built yet |
|---|---|
| 9-step onboarding with autosave and resume, interfaith blending, date insight, simulated pandit/maulvi consultation | Phone-OTP auth (role switcher stands in) |
| Vendor hub: decision bar, discovery, compare, lead modal + consent, quotes, booking | Real WhatsApp / SMS / telephony / Razorpay integrations |
| Vendor portal: inbox, SLA, masked calls, quote builder, milestone payment requests, payouts | Document vault uploads, e-sign, PDF invoices |
| Payment state machine with approval limits, hold/release, disputes, refunds, commission | Seating planner, room blocks, travel and pickup roster |
| Budget tracker, two-family settlement, CSV export | Day-of run sheet and vendor check-in |
| Guest matrix, CSV import, simulated AI RSVP calls, live headcounts | Guest-facing page, family invite link |
| Checklist engine, rituals and samagri, tips | Postgres/PostGIS, Redis queues, PostHog |
| Rule-based suggestions engine, Claude assistant with confirm-before-act | Voice-agent pipeline, multilingual TTS |
| Admin verification, disputes, metrics, audit log | WhatsApp channel for the assistant |

Festival and avoid-window dates in `config/cities.json` are approximate seed values; verify them against a panchang / Hijri calendar source before using them for real decisions.
