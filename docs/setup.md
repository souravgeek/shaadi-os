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
| `ADMIN_KEY` | Enables the real admin console: sign in at `/admin` with this key to see real weddings and triage feedback |
| `SHAADI_DEMO_ADMIN` | `off` hides the demo admin console (sample data only) that the Demo panel opens |
| `SHAADI_SECRET` | Optional secret for signing RSVP links (otherwise a random one is stored with the data) |
| `GOOGLE_PLACES_API_KEY` | Use Google Places (New) for vendor search instead of OpenStreetMap. Restrict the key and set a billing cap |
| `OVERPASS_URL` | Your own OpenStreetMap Overpass endpoint (the public ones are often busy) |
| `PLACES_DAILY_LIMIT` | Live searches per wedding per day (default 60) |
| `PAYMENTS_MODE` | `simulated` (default). `live` needs a payment partner, which isn't integrated |
| `SHAADI_STORE` | Force a backend: `postgres`, `netlify`, `file` or `memory` |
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
Nothing to configure: the Next.js runtime provides the Blobs context and the store uses it. Set
`ADMIN_KEY` in Site settings → Environment variables to use the real admin console. To use Supabase
instead, set `DATABASE_URL` to its connection string (Settings → Database → Connection string,
"Session pooler" URI). The admin console shows which storage is in use.
