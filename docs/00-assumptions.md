# 00 · Assumptions (confirm or correct)

These are the calls made to start building the Shaadi OS prototype. Each one is cheap to
reverse; the ones marked **(swap point)** are isolated behind an interface on purpose.

## Product scope for this prototype

| # | Assumption | Why |
|---|---|---|
| A1 | The first deliverable is the **vertical journey** from brief §16.2: onboarding → share contact (lead) → vendor sees lead → quote → booking → payment request → approval → payment → release. Everything else is built only as far as it supports that path, plus the dashboard, budget, checklist and guest matrix. | Brief §16.2 says to finish one journey before going broad. |
| A2 | Full templates exist only for **Hindu** and **Muslim**; every other taxonomy node falls back to `generic.json`. Interfaith = union of templates with a "ritual difference" flag on events that only one side has. | Brief §3. |
| A3 | **Demo mode is the default**: no real SMS/OTP, WhatsApp, telephony or payment gateway. Vendor replies and AI guest calls are simulated by a deterministic simulator. | Brief §16.4. External integrations need accounts and DLT registration. |
| A4 | **No login in demo mode.** A role switcher (Couple / Vendor / Admin) replaces phone OTP. The auth module is a stub with the OTP contract defined in the API spec. **(swap point)** | Lets the journey be clicked through in one browser. |
| A5 | Persistence is a **JSON file store** (`.data/db.json`) behind a repository module. Postgres/PostGIS is the production target; the entity shapes match `01-data-model.md` one to one. **(swap point)** | Zero-infra prototype: `npm install && npm run dev`. |
| A6 | Backend lives in **Next.js route handlers** (one deployable), not a separate NestJS/FastAPI service. Domain logic is framework-free TypeScript in `src/domain/` so it can move to NestJS unchanged. | Faster vertical build; the domain stays portable. |
| A7 | Payment flow is modelled as **escrow-style hold → release** (funds held until the milestone is confirmed). Real money handling would go through Razorpay Route / Cashfree Easy Split. **(swap point)** | Brief §6.3. The regulatory decision is still open (§17). |
| A8 | Monetisation shown in the UI: **vendor-side commission of 8% on bookings + 2% transaction fee**, shown openly on quotes and payouts. Both are config values. | Open decision §17; picked a common default. |
| A9 | Vendors must be **Verified** to receive leads. Unverified vendors are listed but greyed out with "verification pending". Configurable flag `requireVerifiedForLeads`. | Open decision §17; the stricter default protects trust. |
| A10 | Attire and jewellery: **appointment booking only** in v1, no shopping cart. | Open decision §17. |
| A11 | Languages: UI strings go through a `t()` helper with `en` and `hi` catalogues. Other languages are not translated yet. | Brief §1: English and Hindi first. |
| A12 | Seed data: **~170 synthetic vendors** across the 9 prototype cities, generated deterministically from a fixed seed so demos are reproducible. All names are fictional. | Brief §3. |
| A13 | Approval rule: owners can approve any amount. The primary contact can approve up to the `approvalLimit` set at onboarding (default ₹1,00,000). Above that an owner must approve. | Brief §2 ("can approve within limits"). |
| A14 | Lead SLA = 24 h from creation for the vendor to reach **Called** or later. Breaches are flagged to the couple and count against the vendor's response metric. | Brief §6.2. |
| A15 | Money is stored as **integer rupees**. Paise precision is not needed for planning; the gateway adapter converts. | Avoids float errors in budget math. |

## Out of scope for this first build (designed, not built)

Real AI chatbot/LLM calls (the tool contracts are in the API spec), the voice-agent pipeline,
WhatsApp/SMS delivery, the documents vault upload, the seating planner drag and drop, the travel
agency integration, e-sign, admin disputes UI, PostHog analytics.

## Questions only you can answer

1. Escrow or pass-through payments? This decides whether we need PA-licensed escrow via the partner.
2. Voice vendor and launch languages for AI calling.
3. Commission vs lead fee vs couple subscription mix (A8 is a placeholder).
