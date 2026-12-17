# Environment setup

## Requirements
* Node.js 20+ (developed on 22) and npm.
* Locally nothing else: data is stored in `.data/db.json`. In production use Netlify Blobs (automatic on Netlify) or Postgres.

## Run
```bash
npm install
npm run dev            # http://localhost:3000
npm test               # vitest
npm run typecheck
npm run build && npm start   # production build
```

The first request seeds about 200 synthetic sample vendors and two sample weddings. **Reset demo**
in the Demo panel (or `POST /api/demo/reset`) restores the sample weddings only; real weddings are
never touched. The samples also refresh themselves weekly. `npm run reset` deletes `.data/` locally.

## The AI assistant
The assistant calls Claude (`claude-opus-5-5`) with tools over the platform's own services. It uses
low effort for chat, prompt caching, and the server-side refusal fallback, which is turned on in
`src/server/assistant.ts` (`fallbacks: "default"`).

Credentials (optional):
```bash
ant auth login                  # or set ANTHROPIC_API_KEY
SHAADI_ASSISTANT=llm npm run dev   # needed only when using an `ant auth login` profile instead of an env key
```
Without credentials, or with `SHAADI_ASSISTANT=demo`, the assistant falls back to a rule-based demo
responder (vendor search, ritual lookup, task proposals), so the demo still works offline.

## Environment variables
| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string (for example Supabase). When set, all data goes to table `shaadi_store`, created automatically |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | Server-side Supabase Data API credentials. See the migration steps below. |
| `ADMIN_KEY` | Enables the real admin console: sign in at `/admin` with this key to see real weddings and triage feedback |
| `SHAADI_DEMO_ADMIN` | `off` hides the demo admin console (sample data only) that the Demo panel opens |
| `SHAADI_SECRET` | Optional secret for signing RSVP links (otherwise a random one is stored with the data) |
| `GOOGLE_PLACES_API_KEY` | Use Google Places (New) for vendor search instead of OpenStreetMap. Restrict the key and set a billing cap |
| `OVERPASS_URL` | Your own OpenStreetMap Overpass endpoint (the public ones are often busy) |
| `PLACES_DAILY_LIMIT` | Live searches per wedding per day (default 60) |
| `PAYMENTS_MODE` | `simulated` (default). `live` needs a payment partner, which isn't integrated |
| `SHAADI_STORE` | Force a backend: `supabase`, `postgres`, `netlify`, `file` or `memory` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Turns on "Continue with Google" |
| `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` | Turns on phone sign-in (codes by SMS through MSG91, DLT-approved template) |
| `ADMIN_EMAILS` | Comma-separated Google emails that get the real admin console when signed in with Google |
| `SHAADI_OTP_DEV` | `1` shows sign-in codes on screen instead of sending SMS. Local development only; ignored on Netlify |
| `ANTHROPIC_API_KEY` | Enables the Claude-backed assistant (30 messages a day per wedding) |
| `SHAADI_ASSISTANT` | `llm` to force the model (for profile-based auth), `demo` to force the offline responder |

## Storage
`src/server/store.ts` picks the backend at start-up: Postgres if `DATABASE_URL` is set, Netlify
Blobs when running on Netlify (no setup; the store is site-wide and survives deploys and cold
starts), otherwise a local file. The whole plan is one JSON document; every write is conditional on
the version that was read, and a request that loses the race is replayed on fresh data, so two
people editing at once never overwrite each other. This comfortably serves a beta; split the
document into tables (they mirror `docs/01-data-model.md`) before it grows past a few thousand
weddings.

## Going to production (swap points)
| Today | Replace with |
|---|---|
| Device owner keys and invite links (`src/server/access.ts`) | Phone OTP / Google sign-in, with the same role checks |
| Single-document store | Postgres tables with Row Level Security |
| `simulateCall` (`src/domain/callSim.ts`) | Voice agent behind a telephony provider, with consent per guest |
| Test checkout (`paymentAction`, `PAYMENTS_MODE`) | A regulated payment partner's checkout and webhooks driving `transitionPayment` |
| Recorded notices and invites | WhatsApp Cloud API templates, SMS (DLT) and email |
| `simulateVendors` | Real vendor activity (remove the demo routes) |

## Deploying to Netlify
By default Netlify uses Blobs. Set `ADMIN_KEY` in the server environment to use the real admin console.
A direct PostgreSQL connection via `DATABASE_URL` takes precedence over automatic Supabase detection.

### Supabase over HTTPS

1. In the target project's SQL editor, run [the store migration](../supabase/migrations/20261217000100_wedding_store.sql). It uses the same row as the direct PostgreSQL backend and disables client access to the table. Keep the Data API enabled for the public schema.
2. Before switching from Blobs or another database, back up and transfer any existing wedding document. Changing configuration alone does not copy records. An empty table gets sample data on the first successful load.
3. In Netlify's production Functions environment set `SHAADI_STORE=supabase`, `SUPABASE_URL=https://<project-ref>.supabase.co` and `SUPABASE_SECRET_KEY` to a new server secret. Mark the key as sensitive. Never prefix it with `NEXT_PUBLIC_`. For local development, use an ignored `.env.local` with a separate test project.
4. Redeploy and check that the admin storage label says `supabase`. Verify the expected wedding records and a saved edit after reload. If a read fails, check the server logs for the HTTP status. A 404 can mean the table is missing from the Data API schema cache.

## Switching on sign-in and live vendor search (one-time, in Google Cloud, MSG91 and Netlify)

All keys go in Netlify → Site configuration → Environment variables, then trigger a redeploy.

**Google sign-in**
1. Google Cloud console → create a project "Taiyaari" → APIs & Services → OAuth consent screen: External, app name Taiyaari, your support email, add the privacy page `https://shaadi-os.netlify.app/privacy`. Publish the app.
2. Credentials → Create credentials → OAuth client ID → Web application.
   Authorised redirect URI: `https://shaadi-os.netlify.app/api/auth/google/callback` (add `http://localhost:3000/api/auth/google/callback` for local testing).
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Optionally `ADMIN_EMAILS=you@gmail.com` to use the admin console by signing in with Google.

**Google Places (vendor search)**
1. Same project → APIs & Services → Library → enable "Places API (New)". Billing must be on.
2. Credentials → Create credentials → API key. Restrict it: API restrictions → Places API (New) only. Application restrictions: none (it is used from the server only and never sent to the browser).
3. Billing → Budgets & alerts: set a monthly budget with an alert. `PLACES_DAILY_LIMIT` caps searches per wedding per day (default 60).
4. Set `GOOGLE_PLACES_API_KEY`. Search then uses Google instead of OpenStreetMap. Only place IDs are stored; details are fetched fresh, as Google's terms require.

**Phone sign-in (SMS codes)**
1. Create an MSG91 account and complete DLT registration (entity and a header/sender ID) on a telecom DLT portal; this is a legal requirement for SMS in India and takes a few days.
2. Register an OTP template on DLT and in MSG91, for example "{#var#} is your Taiyaari sign-in code. It expires in 10 minutes. Do not share it." Note the MSG91 template ID.
3. Set `MSG91_AUTH_KEY` (MSG91 → API) and `MSG91_TEMPLATE_ID`.
Until these are set, the sign-in page shows phone sign-in as "will be switched on" and offers Google.

Codes are six digits, valid 10 minutes, 5 tries, 30 seconds between resends, at most 5 per number and 8 per network address an hour; they are stored only as keyed hashes and never logged.

## Communication Hub simulations

Open **Communication Hub** in a wedding as the couple, primary contact or coordinator. WhatsApp and AI Calls preview personalised scripts. Voice playback uses an installed local English or Hindi voice when available. Test mode assumes opt-in solely for rehearsal. It never records consent, makes calls, sends messages, changes guest responses or charges anyone. The older simulator that changes RSVPs is restricted to sample weddings.

Under **Automations**, enable the desired rules and save the schedule. Select a date and choose **Simulate this day** to try the saved rules immediately using the current guest list and plan. Rehearsals do not consume scheduled runs. The latest 25 tests per wedding appear in **Delivery Reports**.

For unattended simulations, set a random server-only `COMMUNICATIONS_CRON_SECRET` and configure a trusted scheduler to POST to `/api/communications/schedule` every 15 minutes over HTTPS. Supply `Authorization: Bearer <secret>` from the scheduler's secret store. Without the secret, requests are rejected. The endpoint processes all enabled weddings, running each due rule once per Indian calendar day at or after the selected hour and before 20:00 IST. Missed days are skipped. Use persistent storage shared by the scheduler and web app. Demo time travel does not advance the scheduler.

There is no live delivery switch. Live operation requires provider integration, verified channel consent and opt-out handling, delivery callbacks and a separate approval process.

## Vendor applications

Use `/vendor/onboarding` to apply, review status, resubmit or withdraw. Signed-in applications belong to the account. Anonymous applicants need their original browser cookie. Drafts are local to this browser and exclude contact fields. An application covers one primary service, its service cities, optional blocked dates and up to three packages or a custom quote.

Only a real admin can use the application queue in `/admin?tab=vendors`. Confirm business ownership and the public mobile with the applicant using the private review email before publishing. Changes requested by a reviewer are visible in the applicant portal. Edits require a new review. No identity documents or bank details are collected.

Approved listings appear in real wedding workspaces for the requested category and city. Blocked event dates and insufficient catering or venue capacity exclude a listing. Couples can call or shortlist a partner without sending the couple's personal information. Synthetic vendors, simulated leads and payouts remain isolated. Deleting a listing removes it from future search and hides its phone on existing shortlists, which retain the saved business name and the couple's interaction history.

## Workspace roles and onboarding

The public entry point is `/onboarding`. Signed-in users see the same role tour and consent form at `/account/welcome`. A role selection records a preference only. Membership comes from creating a wedding or accepting a personal invitation. Owners assign collaborators in **Family and settings**.

Open `/admin?tab=permissions` and authenticate with a strong server-only `ADMIN_KEY` or an allowlisted, verified Google account configured through `ADMIN_EMAILS`. Admin key sessions use signed cookies valid for 12 hours. Rotating the key invalidates them. Demo admins can explore an unsaved copy of the defaults.

The panel controls primary contact, family collaborator and coordinator permissions across all weddings. Owners retain setup and deletion rights, support has read-only workspace access and vendor applications do not grant membership. Payment approval and checkout remain restricted to owners and primary contacts. Changes include dependent permissions, so review the pending list before saving. Each save checks the revision and writes an audit entry. New requests use the latest policy. Reload an already-open workspace to refresh its navigation. A role reset takes effect after saving.

### Password sign-in and sample accounts

Users can register at `/signin` with a username and a 12–128 character password. The server stores a salted scrypt hash separately from exported profiles. New users finish consent and choose a portal. Returning users go directly to their saved portal. Password recovery is unavailable.

The optional server-only `SHAADI_TEST_KEY` enables six signed test identities. Use a random secret of at least 32 bytes. Rotating or removing it invalidates test credentials and sessions after redeployment. Test sessions last eight hours. They share the `trial_v1` Supabase document. Local tests use a separate directory under `SHAADI_DATA_DIR` or an in-memory store. Test administrators can change permissions only in a verified test transaction. Keep the key and generated passwords outside the repository.
