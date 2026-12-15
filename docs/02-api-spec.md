# 02 · API spec (v0)

JSON over HTTPS. All routes are under `/api`. In production every wedding-scoped route checks
that the caller holds a Role on that wedding; in demo mode the role comes from the
`x-demo-role` header / role switcher. Errors: `{ "error": string }` with 400/403/404/409.

✅ = implemented in the prototype.

## Auth (production contract, stubbed in demo)
| Method | Path | Body → Response |
|---|---|---|
| POST | /auth/otp/request | `{phone}` → `{requestId}` |
| POST | /auth/otp/verify | `{requestId, otp}` → `{token, user}` |

## Config ✅
| GET | /config | → `{taxonomy, templates, vendorCategories, budgetBuckets, cities}` |

## Weddings ✅
| Method | Path | Notes |
|---|---|---|
| POST | /weddings | Create a draft from onboarding step 1. → `Wedding` |
| GET | /weddings/:id | → `{wedding, events, contacts}` |
| PATCH | /weddings/:id | Partial update; used by autosave on every wizard step. |
| POST | /weddings/:id/finish-onboarding | Generates tasks from the checklist templates, writes the audit entry. |
| GET | /weddings/:id/state | Dashboard aggregate: progress, budget, next actions, suggestions, RSVP summary, upcoming payments. Also the `get_wedding_state` tool for the AI. |
| PUT | /weddings/:id/events | Replace the event list (wizard step 5 / event planner). |
| PUT | /weddings/:id/contacts | Replace contacts + routing rules (step 6). |

## Vendors ✅
| GET | /vendors?category&city&q&minPrice&maxPrice&minRating&date&guests&sort | Discovery. `date` excludes blocked dates; `guests` filters by capacity. Sort: relevance\|price\|rating. Also the `search_vendors` tool. |
| GET | /vendors/:id | Vendor detail with packages and availability. |

## Final decisions ✅
| PUT | /weddings/:id/decisions/:categoryId | `{decision, vendorName?, contact?, contractAmount?, advancePaid?, paymentDates?}` |

## Leads ✅
| POST | /leads | `{weddingId, vendorId, eventIds[], date, guestCount, budgetMin, budgetMax, notes, callbackDate, callbackWindow, callContactId, consent:true}` → `Lead`. 422 if no consent; 409 if the vendor is unverified or already has an open lead for this wedding. Also the `create_lead` tool. |
| GET | /leads?weddingId= \| ?vendorId= | Couple view / vendor inbox. The vendor view masks the phone until the lead is accepted. |
| POST | /leads/:id/status | `{to, by}`. Forward-only transitions except `lost`. |

## Quotes and bookings ✅
| POST | /quotes | `{leadId, items[], gstPct, validDays}` → moves the lead to `quote_shared`. |
| POST | /quotes/:id/accept | Couple accepts → creates `Booking` with the default milestone schedule (30/50/20) and moves the lead to `booked`. |
| GET | /bookings?weddingId= \| ?vendorId= | |

## Payments ✅
| POST | /payment-requests | Vendor raises a request for a booking milestone. |
| GET | /payment-requests?weddingId= \| ?vendorId= | |
| POST | /payment-requests/:id/transition | `{action, actor:{role, contactId?}, method?}` where action ∈ approve, reject, cancel, pay, confirm_milestone, dispute, refund, resolve_release, resolve_refund. Rejects illegal transitions (409) and approvals over the actor's limit (403). |

## Guests ✅ (subset)
| GET/POST | /weddings/:id/guests | List / add (bulk `{guests:[]}` for CSV import). |
| PUT | /weddings/:id/invites | `{guestId, eventId, invited}` matrix toggle. |
| POST | /weddings/:id/campaigns | `{eventIds[], guestIds[], channel}`. Demo mode runs the simulated AI call and writes outcomes. Also the `schedule_call_campaign` tool. |

## Tasks ✅
| GET | /weddings/:id/tasks | |
| PATCH | /tasks/:id | `{status?, ownerContactId?, dueDate?}` |

## Suggestions ✅
| POST | /weddings/:id/suggestions/:key | `{action: dismiss \| snooze}` |

## Demo ✅
| POST | /demo/simulate-vendors | Moves open leads one step along a realistic path and auto-quotes. |
| POST | /demo/reset | Wipes `.data/db.json` and re-seeds. |

## AI tool contracts (for the orchestrator, §11)

Each tool maps to the endpoint above and is executed **only after the user confirms** when it has
side effects:

| Tool | Endpoint | Confirm? |
|---|---|---|
| get_wedding_state | GET /weddings/:id/state | no |
| search_vendors | GET /vendors | no |
| create_lead | POST /leads | **yes** |
| update_budget | PATCH /weddings/:id `{budgetSplit}` | **yes** |
| create_task | POST /weddings/:id/tasks | **yes** |
| add_event | PUT /weddings/:id/events | **yes** |
| schedule_call_campaign | POST /weddings/:id/campaigns | **yes** |
| draft_message | (LLM only, no side effect) | no |
| explain_ritual | retrieval over `config/templates/*.rituals` | no |
