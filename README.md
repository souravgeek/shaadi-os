# Taiyaari (तैयारी)

*Shaadi ki taiyaari, sorted.* Formerly Shaadi OS; the repository keeps its old name.

A free planning workspace for Indian weddings, built for the whole family: events with times, a
checklist worked back from the date, a budget with who pays what, guest lists with RSVP links,
menus and rooms that count themselves from RSVPs, and a run-of-show for the day. Vendors near the
venue's pincode come from public map data; the two sample weddings also have sample partner vendors
so the full quote, booking and test-payment flow can be tried.

Full templates for **Hindu** and **Muslim** weddings (with regional variants). Other traditions run
on a generic template plus custom events.

```bash
npm install
npm run dev        # http://localhost:3000, seeds the sample data on first request
npm test           # 77 tests: domain logic, permissions, store, consistency, end-to-end journeys
```

* [docs/v2-status.md](docs/v2-status.md): what the v2 audit asked for, what was built, what was skipped, QA results.
* [docs/setup.md](docs/setup.md): environment and deployment. [docs/admin-guide.md](docs/admin-guide.md): operations.
* The product guide with both demo walkthroughs is in the app at `/guide`.

## Try it

1. `/` then **See a sample wedding**: Ananya & Rohan, Hindu Punjabi destination wedding in Jaipur, 84 days to go (dates are relative to today, so the countdown never goes stale).
2. The **Viewing as** chip at the top switches between family members: the couple, Rajesh (primary contact, approves up to ₹1 L), Meera and Karan (family, own tasks and guest quotas, no budget), Simran (coordinator, no money). Each role changes the home screen, the navigation, the data shown and the actions allowed, and the server enforces it.
3. The **Demo** tab (bottom left, or Shift+D) has: simulate vendor replies, simulate an RSVP wave, time travel, Present mode and Reset demo. It only exists inside the sample weddings.
4. **Start planning** creates a real wedding, private to you. Sign in with your phone or Google to open it on any device; family members join through personal invite links (Family and settings). Family collaborators never see money.

## Architecture

```
config/                  traditions, events, times, run-of-show blocks, rituals, checklists, menus,
                         cities, pincodes, marriage-registration steps (JSON, no code)
src/domain/              framework-free logic: budget, progress, payments (two-person approval),
                         permissions, menu plates and cost, rooms, day-of cascade, event checks,
                         guest import, suggestions, templates, sunset (Maghrib) time
src/server/store.ts      persistence: Postgres (DATABASE_URL) → Netlify Blobs → local file;
                         optimistic writes, replayed on conflict
src/server/access.ts     who is looking: device owner key, member invite keys, demo personas, admin
src/server/services.ts   core use-cases (one function per API operation / assistant tool)
src/server/planning.ts   menus, rooms, day-of · listings.ts + places.ts: live vendor search
src/server/community.ts  feedback, ideas board, admin insights
src/app/api/**           route handlers; every one runs in a transaction behind a permission check
src/app/**               screens (server components + small client islands)
tests/                   vitest
```

## Built vs not yet

| Built and working | Not built (needs an outside service or a decision) |
|---|---|
| Persistent storage on Netlify (Blobs) or Postgres; new weddings survive | Phone and Google sign-in switch on when their keys are set (docs/setup.md) |
| Workspace generator (idempotent), 9-step onboarding with pincode lookup, payer split, interfaith review, sample fill | Row Level Security in Postgres (enforced in the app layer instead) |
| Vendor applications, admin review, matching and shortlisting | Live vendor lead inbox and payouts |
| Real roles with server-side checks; personal invite links; family quotas with approval | Sending WhatsApp, SMS, email (invites, vendor outreach and delay notices are recorded, not sent) |
| Overview, Events v2 with spine, toggles, times, checks; Day-of with delay cascade | Real telephony for AI calls (calls are simulated) |
| Menu planner, Stay and travel (heat grid, auto-allocate, rooming list diff) | Real payment gateway and escrow (test mode only) |
| Guests: capacity table, import with duplicate check, RSVP links, segments | Document uploads, OCR, e-sign; seating planner; PDFs (print to PDF instead) |
| Live vendor search near a pincode (OpenStreetMap, or Google Places with a key), shortlist, call log | Claiming an external map listing and automated vendor identity verification |
| Test-mode payments with fake checkout, receipts marked TEST; outside-payment ledger | PostHog, Sentry, uptime monitoring |
| Feedback tab, ideas board, admin insights, readable audit log, verification checklist | Playwright end-to-end suite and visual checks (browser install not available here) |
| Product guide with both demo flows; privacy page (draft) | Urdu (right-to-left) |

Festival windows in `config/cities.json` are approximate; the app says so wherever it uses them.
