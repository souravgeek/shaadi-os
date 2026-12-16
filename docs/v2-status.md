# Shaadi OS v2: status against the audit and improvement prompt

The audit PDF has four parts. Where they conflict, later parts win (D over C over B over A), and
Part D sets the order of work. This file follows the builder rules: what changed, what was
skipped, open questions, and which QA items were run.

## Root cause of "a new couple doesn't get a workspace" (Part D §28.2)
Cause 1 from the list. The app stored everything in one JSON file. On Netlify the project folder is
read-only, so the earlier fix moved the file to the function's temp folder, which is per instance
and wiped on cold start: a new wedding was written to one instance and missing on the next request.
Fix: `src/server/store.ts` now uses Netlify Blobs on Netlify (site-wide, persistent) or Postgres when
`DATABASE_URL` is set, with conditional writes and replay on conflict. Causes 2 to 9 were checked:
workspace routes load any id from the store; finishing step 9 runs the generator; the redirect goes
to the new id; every request shows the server's error message with a retry; Continue shows inline
reasons; drafts autosave on the device; a wedding is owned by the device key from step 1.

I could not open the deployed site's network tab or function logs from here, so the reproduction
was done against a local production build with the Netlify settings.

## What changed, by part

**Part D: flows, roles, frontend v3, name**
* Persistent store (above). Workspace generator `generateWorkspace`: idempotent, adds events with
  times by offset, tasks dated back from the date (compressed timeline flagged), a date-consultation
  task when no date, menu shells, owners from routing; never deletes edited or finished work.
* Real roles: Couple, Primary contact, Family collaborator, Coordinator, plus Vendor and Admin.
  `src/domain/permissions.ts` is the matrix; every API route checks it (403 otherwise) and the UI
  hides what a role can't use. "Viewing as" in the sample weddings impersonates seeded people through
  the same checks. Seeded people: Ananya, Rohan, Rajesh, Meera, Karan (40-guest quota), Simran.
* Overview v3: compact hero with the countdown numeral, a risk strip only when needed, "Your next
  three moves" with owner chips, "Where you stand", the timeline spine, three quiet columns. Family
  members get "My part"; the primary contact gets approvals and callbacks first.
* One demo story: Ananya & Rohan, Jaipur, today + 84 days, ₹45 L, 5 events, 248 invited, 186
  confirmed, 3 of 6 essential vendors locked, about ₹24 L committed. Dates are relative to today.
* Name: kept "Shaadi OS", moved to `src/lib/brand.ts` so a rename is one change (decision pending).

**Part C: test payments, real vendor data by pincode**
* `payments_mode = simulated`: test checkout (UPI, card, netbanking tabs, Succeed/Fail, slow network)
  that never asks for card or UPI details; receipts say TEST and "not a valid tax invoice"; "Test
  mode" banner; real paid and test paid kept apart, budget progress uses real money only; "Log a
  payment I made outside" ledger with vendor-confirmed badge.
* Pincode on onboarding step 3 and per event, validated and resolved (bundled table, then India Post,
  then OpenStreetMap for the centroid). Live search per category near the pincode with radius:
  Google Places (New) when `GOOGLE_PLACES_API_KEY` is set (nothing stored but place IDs), otherwise
  OpenStreetMap via Overpass with mirrors. Labels: Public listing, Sample, Added by you. No invented
  prices, ratings or capacity: "ask for a quote" and a What to ask list. Shortlist, call/WhatsApp,
  interaction log, manual quote, "We booked them" (updates progress, budget, tasks), "Invite to
  Shaadi OS" (recorded; nothing about the couple is shared). Real workspaces never show sample vendors.

**Part B: public launch**
* Two kinds of workspace: sample weddings (public, shared, reset weekly) and real ones (private).
* Access without passwords for now: the creating device holds an owner key (http-only cookie, only
  the hash stored); family members get personal invite links with their own keys; anyone else sees
  "This wedding is private" and the APIs return 403.
* Analytics: our own event table (no names, phones or free text), admin Overview, Users with
  timelines, funnel, activation, feature usage. Feedback tab on every page, "Add my tradition",
  public ideas board after moderation, votes, admin triage.
* Privacy: export my data (JSON) and delete the wedding (removes every guest record), plain-language
  privacy page (draft, flagged as not yet reviewed by a lawyer). Rate limits on feedback, votes,
  RSVPs, wedding creation and admin sign-in; honeypot on feedback; secrets never returned by APIs.
* Product guide at `/guide` with module guides, both demo flows (with presenter notes at
  `?present=1`), FAQ and glossary.

**Part A: audit fixes, design system, modules**
* Section 1.2 fixes: visible on/off per event with a consequence line, and every screen reads the
  same enabled list; progress counts required vendors only and events needing none say "Nothing to
  book"; capacity table and nudges per event; rooms per night instead of "guest-nights";
  independent RSVPs per event in the seed; start and end times with overlap, travel, 10 pm, Maghrib
  (computed sunset), festival-window and long-gap checks; finalizing a vendor ticks its task and
  un-finalizing reopens it; one owner chip with relation per task; unverified vendors don't show
  "Share my contact"; "Based in Delhi, serves Gurgaon"; singular and plural category names and one
  city formatter; one money rule (full grouping in tables, lakh in tiles, never "k"); payment policy
  stated in the UI and GST on platform fees on the vendor statement; readable audit log; demo
  controls moved into the Demo panel; one responsive nav with a line-icon set; no emoji.
* Design system: warm paper and ink tokens, a single maroon accent, event colours, muted status
  colours, Fraunces headings with Figtree body and Noto Serif Devanagari for Hindi, tabular figures,
  cards only for things people pick up, visible focus, 40px+ targets, reduced motion respected.
* Two-person approval: the primary contact approves up to ₹1 L; above the ₹2 L threshold two
  different people approve, and an owner must be one of them above the primary's limit.
* New modules: Menu planner (templates by community, item library with diet tags and allergens,
  plates from RSVPs with kids at half a plate and a share of pending, wastage, service, crockery,
  staff meals, GST, bar hidden for alcohol-free events, Jain and halal warnings, family comments,
  freeze with version history); Stay and travel (heat grid, hotel blocks, auto-allocate keeping
  households together with elders first, move by drag or menu, rooming list CSV with "changed since
  sent", arrivals board); Day-of (run-of-show from template blocks, delay cascade with queued
  notices, vendor check-in, emergency sheet, family duty cards); Documents (registration steps for
  the Hindu Marriage Act, Special Marriage Act and Nikah, after-wedding checklist); counter-offers and
  quote versions; household RSVP links (signed, no login, with travel and stay questions); family
  quotas with approve or trim; guest import with duplicate detection; segments.
* Assistant: starter prompts per screen, page context, 30 messages a day per wedding, and it refuses
  to present sample vendors to a real wedding.

## Skipped or partial, and why
| Item | Why |
|---|---|
| Turning on phone and Google sign-in | Built; needs MSG91 (with DLT) and Google OAuth keys, which only the owners can create |
| Supabase Row Level Security, per-table schema | Data is one document; checks are in the app layer. Postgres is supported via `DATABASE_URL` |
| Sending WhatsApp, SMS, email (invites, outreach, delay notices, daily digests) | Need provider accounts and approved templates; recorded instead |
| Real calls, real payments, escrow, GST invoices | Need telephony and a regulated payment partner |
| Vendor sign-up, claim flow, OTP to the listed number | Need SMS; the vendor portal is a sample |
| Document uploads, OCR, e-sign, PDFs | Need file storage; print to PDF works for receipts and menus |
| Seating planner, transport roster assignment, guest-facing schedule page, inbox | Not built in this pass |
| Guided tour overlay, printable persona summaries, Pitch dashboard at /admin/pitch | The Guide page has both flows step by step; admin Overview has the metrics |
| Six seeded weddings | Kept two, per Part D §30.6 ("keep one demo story") |
| Urdu right-to-left, full Hindi coverage | Navigation and key labels are translated; most body copy is English |
| PostHog, Sentry, consent banner | No third-party analytics or cookies are used, so no banner is needed yet |
| Playwright end-to-end suite, Lighthouse, axe, visual checks (QA 17, 59, 64) | The browser download is blocked in this environment; checks were done over HTTP |
| Edits in sample weddings held per session | Sample edits are shared and reset weekly or on demand |

## QA run (local production build, Netlify settings)
Passed over HTTP: 1 (landing, no demo controls, no emoji); 2 and 3 through the API and sample fill;
4 (toggling an event updates Home, Guests, Menu, Budget; also a unit test); 6, 7 (lead, quote,
counter-offer, revised quote, accept); 8 (test pay, fail then succeed, TEST receipt); 9 (task ticks,
date blocked); 11 (simulated campaign); 12 (auto-allocate and move); 13 (freeze and version); 14
(time travel 84 → 7 days, real weddings unaffected); 15 and 52 (Rajesh's approval is 1 of 2, a family
member gets 403, Ananya completes it); 19 (admin feedback, verification, readable audit); 20 (reset
keeps real weddings); 25 (RSVP link, tampered link rejected); 26 and 48 (a stranger sees "private",
APIs return 403); 32 (pincode 302001 resolves, 12345 rejected); 40, 41; 42 (real workspace shows no
sample vendors); 44 (no date: date pending and a consultation task); 51; 53 (quota overflow goes to
approval); 54 (budget is hidden from and refused to family members); 56 (admin support view is
read-only); 58 (family member's PATCH gets 403). Partly: 43 (events, dates, budget and tasks checked,
but not a split-city plan), 47 (the generator is idempotent; the network-off retry was not run), 50
(the seed is a compressed timeline; the banner wasn't checked visually), 55 (the portal filters to
sample-wedding leads; not checked per vendor).
Live search (34) returned a friendly "servers are busy" message during testing because the public
OpenStreetMap servers were at capacity; set `GOOGLE_PLACES_API_KEY` or `OVERPASS_URL` for
reliable results. Not run: 10 with a 150-row file (import logic is unit-tested), 16 and 17 visually,
18, 21–24, 27–31, 33, 35–39, 45–46 visually, 57, 59–64.

Automated: 77 vitest tests, including a store conflict test, a cross-screen consistency test, the
two journeys, permissions, menu plates and cost, rooms, the delay cascade and event checks.

## Decisions taken on 2026-12-16 and what was done
1. **Rename to Taiyaari**: done through `src/lib/brand.ts` (wordmark with तैयारी, page titles, manifest, assistant, invite messages; hero line "Shaadi ki taiyaari, sorted."). The repository, Netlify site name, cookies and stored data keys keep "shaadi-os" so nothing breaks. Trademark and domain clearance is still yours to do.
2. **Phone and Google sign-in**: built. Accounts with sessions on any device, linking both methods to one account, the consent screen (terms, privacy, 18+, optional emails) and "What brings you here?", post-login routing (one wedding: straight in; several: account page; none: welcome), weddings this device already owned are claimed by the account, invite links add the wedding to a signed-in account, sign out and sign out everywhere, export my data, delete my account. Each method switches on when its keys are set (see setup.md); neither is configured yet. QA 21–22 and 30 can be run once the keys are in.
3. **Stay on Netlify Blobs**: no change.
4. **Google Places**: the integration was already built; it switches on with `GOOGLE_PLACES_API_KEY` (steps in setup.md).
5. **Family collaborators don't see money**: hidden on Budget (already), and now on Events (impact line), Menu (prices and cost panel), Stay (room rates and costs), Vendors (category budget, quote amounts, sample price list), in the wedding, quotes, bookings, leads and menus APIs, and in the assistant.
6. **Privacy page**: stays marked as a draft until a lawyer reviews it.

## Decisions still open
1. Free quotas: 30 assistant messages a day and simulated calls only; confirm.
2. Cover photos: couple uploads only, licensed stock, or illustration?
3. Who pays for SMS, and DLT registration for the sender ID.
