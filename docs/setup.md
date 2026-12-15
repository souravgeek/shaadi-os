# Environment setup

## Requirements
* Node.js 20+ (developed on 22) and npm.
* No database or other services: the prototype stores data in `.data/db.json`.

## Run
```bash
npm install
npm run dev            # http://localhost:3000
npm test               # vitest
npm run typecheck
npm run build && npm start   # production build
```

The first request seeds about 200 synthetic vendors and two demo weddings. Reset at any time with
**Reset demo** in the top bar, `POST /api/demo/reset`, or `npm run reset` (deletes `.data/`).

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
| `ANTHROPIC_API_KEY` | Enables the Claude-backed assistant |
| `SHAADI_ASSISTANT` | `llm` to force the model (for profile-based auth), `demo` to force the offline responder |

## Going to production (swap points)
| Prototype | Replace with |
|---|---|
| `src/server/store.ts` JSON file | Postgres (+PostGIS) repository; tables mirror `docs/01-data-model.md` |
| Role-switcher cookie (`src/server/http.ts#currentRole`) | Phone OTP sessions + per-wedding RBAC |
| `simulateCall` (`src/domain/callSim.ts`) | Voice agent: telephony → streaming STT → LLM dialog → TTS |
| `pay` action in the payments service | Razorpay / Cashfree order + webhook driving `transitionPayment` |
| `simulateVendors` | Real vendor activity (delete the demo routes) |

## Deploying to Netlify / Vercel (demo only)
Serverless hosts have a read-only project folder, so the store writes to the OS temp folder
(or keeps data in memory if nothing is writable). That data is **per function instance and is
wiped on cold start**: changes can disappear or differ between requests. That's fine for a
click-through demo; real users need the Postgres store (assumption A5), for example on Supabase.
Set `SHAADI_DATA_DIR` to override the folder.
