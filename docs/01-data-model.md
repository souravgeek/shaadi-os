# 01 · Data model

Production target: PostgreSQL (+PostGIS for vendor service areas). The prototype stores the same
shapes in `.data/db.json`; types live in [`src/domain/types.ts`](../src/domain/types.ts).
Legend: ✅ implemented in prototype · ◻️ designed only.

Conventions: `id` = text (ULID-style), money = integer INR, timestamps = ISO-8601 UTC,
every wedding-scoped row carries `weddingId` for per-wedding access scoping.

## Identity and access

| Entity | Key fields | |
|---|---|---|
| User | id, phone (unique), email?, name, preferredLanguage | ◻️ (demo uses role switcher) |
| Role | userId, weddingId?, role ∈ owner \| primary_contact \| family \| coordinator \| vendor \| officiant \| admin, approvalLimit? | ◻️ |
| AuditLog | id, weddingId?, actor, action, entity, entityId, before?, after?, at | ✅ |
| Consent | id, subjectType (contact/guest), subjectId, purpose (lead_share/ai_call/whatsapp), givenAt, revokedAt? | ✅ (lead share) |

## Taxonomy and templates (config, not code)

| Entity | Source | |
|---|---|---|
| WeddingTaxonomyNode | `config/taxonomy.json`: id, label, parentId, templateId | ✅ |
| WeddingTemplate | `config/templates/*.json`: id, events[], rituals[], checklist[], tips[] | ✅ |
| EventTemplate | inside template: key, name, defaultOn, vendorCategories[], typicalGuestsPct, ritualItems[] | ✅ |
| ChecklistTemplate | inside template: key, title, category, offsetDays (before main date), dependsOn[] | ✅ |
| RitualItem | inside template: eventKey, item, arrangedBy, buyByOffsetDays | ✅ |
| VendorCategory | `config/vendor-categories.json`: id, label, leadTimeDays, budgetBucket | ✅ |

## Wedding core

```
Wedding 1─N Event 1─1 EventLocation
Wedding 1─N Contact 1─N ContactRoutingRule
Wedding 1─1 BudgetPlan 1─N BudgetCategory
Wedding 1─N Task, Lead, Booking, FinalizedVendorRecord, Guest, Suggestion
```

| Entity | Key fields | |
|---|---|---|
| Wedding | id, templateIds[], taxonomyNodeIds[], customTradition?, brideCity, groomCity, weddingCity, isDestination, totalBudget, flexibilityPct (0/10/20), fundedBy (couple/parents/shared), approvalLimit, vibe, palette, mustHaves, sensitivities, mainDate?, datesDecided, onboardingStep, createdAt | ✅ |
| Event | id, weddingId, templateKey?, name, enabled, city, date?, time?, guestsBride, guestsGroom, venueType, setting (indoor/outdoor), timeOfDay, foodPrefs[], ritualDifference? | ✅ |
| Contact | id, weddingId, name, phone, whatsapp?, email?, side, relation, planningRoles[], isPrimary, language, contactHours | ✅ |
| ContactRoutingRule | weddingId, vendorCategoryId, contactId | ✅ (default + per-category) |
| BudgetPlan / BudgetCategory | weddingId, bucket, plannedPct, plannedAmount (derived) | ✅ (stored as `budgetSplit` map) |

## Marketplace

| Entity | Key fields | |
|---|---|---|
| Vendor | id, categoryId, name, city, serviceCities[], verified, rating, reviewCount, priceMin, priceMax, priceUnit (per_plate/per_event/package), capacityMin?, capacityMax?, styles[], tags[], featured, responseHours, commissionPct | ✅ |
| VendorProfile (category attributes) | vendor.attrs: venue{rooms, outsideCaterer, alcohol, parking, curfew, rainPlan}, caterer{cuisines, jain, halal, staffRatio}, photographer{drone, albums}, officiant{rituals, languages, consultFee} | ✅ |
| VendorService/Package | id, vendorId, name, price, inclusions[] | ✅ |
| VendorAvailability | vendorId, blockedDates[] | ✅ |
| Lead | id, weddingId, vendorId, eventIds[], date, guestCount, budgetMin, budgetMax, notes, callbackDate, callbackWindow, callContactId, consentId, status, slaDueAt, createdAt | ✅ |
| LeadStatusHistory | leadId, from, to, by, at | ✅ (embedded `history[]`) |
| Quote / QuoteLineItem | id, leadId, vendorId, items[{label, qty, unitPrice}], gstPct, validUntil, status (sent/accepted/declined) | ✅ |
| Booking | id, weddingId, vendorId, quoteId, categoryId, contractAmount, milestones[{label, pct, dueDate}], status (confirmed/cancelled/completed) | ✅ |
| FinalizedVendorRecord | id, weddingId, categoryId, decision (yes/no/looking/not_needed), vendorName, contact, contractAmount, advancePaid, paymentDates[], offPlatform | ✅ |
| Contract | id, bookingId, documentId, signedAt? | ◻️ |

## Money

PaymentRequest state machine ([`src/domain/payments.ts`](../src/domain/payments.ts)):

```
             approve            pay              confirm_milestone
REQUESTED ─────────▶ APPROVED ───────▶ PAID_HELD ─────────────────▶ RELEASED
    │ reject            │ cancel           │ dispute       ▲
    ▼                   ▼                  ▼               │ resolve_release
 REJECTED           CANCELLED          DISPUTED ───────────┘
    ▲ (REQUESTED can also be cancelled)    │ resolve_refund / refund
                                           ▼
                                        REFUNDED  (also reachable from PAID_HELD)
```

| Entity | Key fields | |
|---|---|---|
| PaymentRequest | id, weddingId, bookingId, vendorId, milestoneLabel, amount, dueDate, status, approvedBy?, history[] | ✅ |
| Payment | id, paymentRequestId, method (upi/card/netbanking/emi), gatewayRef, amount, paidAt, paidBySide | ✅ (embedded) |
| Receipt / Invoice | id, paymentId, number, gstAmount, pdfUrl | ✅ receipt no. / ◻️ PDF |
| Payout | id, vendorId, paymentRequestId, gross, commission, fee, net, releasedAt | ✅ (derived on release) |
| Refund | paymentRequestId, amount, reason | ✅ (state only) |

## Guests

| Entity | Key fields | |
|---|---|---|
| Guest | id, weddingId, name, phone, side, relation, group, city, dietary, needsStay, needsTravel, vip, plusOnes, language, doNotCall | ✅ |
| GuestEventInvite | guestId, eventId, invited (default true), rsvp (pending/confirmed/declined/maybe), attendingCount | ✅ (sparse override map) |
| CallCampaign / CallAttempt / CallTranscript | campaignId, eventIds[], guestIds[], channel, window, attempts[{guestId, outcome, summary, transcript}] | ✅ simulated |
| GuestGroup | name (= guest.group) | ✅ (derived) |

## Planning and ops

| Entity | Key fields | |
|---|---|---|
| Task | id, weddingId, templateKey?, title, category, dueDate, ownerContactId?, dependsOn[], status (todo/doing/done), comments[] | ✅ |
| Suggestion | computed: id (rule key), severity, title, body, action{href} ; persisted: dismissed/snoozedUntil | ✅ |
| Consultation | id, weddingId, officiantVendorId, slot, birthDetails?, proposedDates[], status | ◻️ |
| Document, Review, Conversation, Message, Notification, MessageTemplate | | ◻️ |

## Derived metrics (tested in `tests/`)

* **Progress** = finalized applicable categories ÷ applicable categories. Applicable = union of the
  enabled events' vendor categories, minus categories marked `not_needed`. Finalized = a confirmed
  booking OR a FinalizedVendorRecord with `decision = yes`.
* **Budget per bucket**: planned = total × pct; committed = Σ booking contract + Σ off-platform
  contract; paid = Σ payments in PAID_HELD/RELEASED + Σ off-platform advancePaid; balance =
  committed − paid; overrun = committed > planned.
* **Utilisation** = (committed) ÷ total; ceiling = total × (1 + flexibility).
* **Headcount(event)** = Σ over invited guests of (1 + plusOnes); confirmed headcount uses
  `attendingCount` where RSVP = confirmed.
