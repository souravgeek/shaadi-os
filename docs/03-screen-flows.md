# 03 · Screen flows

## Primary journey (built first)

```
[Landing] ─ Start planning ─▶ [Onboarding 1..9] ─ Confirm ─▶ [Dashboard]
                                                               │
                                     "Next action: book Venue" ▼
                                                     [Vendor Hub › Venue]
                                                       │ decision bar: Looking
                                                       │ discovery list → compare (≤3)
                                                       ▼
                                             [Share my contact modal]
                                         events · date · guests · budget ·
                                         callback window · who to call · consent
                                                       │ POST /leads
                     ┌─────────────────────────────────┴──────────────────────┐
                     ▼ (couple)                                               ▼ (vendor)
         Lead status chip: Sent → Seen → Called…            [Vendor Portal › Lead inbox]
                                                            accept / call / send quote
                                                                    │ quote builder
                     ┌──────────────────────────────────────────────┘
                     ▼
        [Vendor Hub › My leads] Accept quote ─▶ Booking (milestones 30/50/20)
                                                          │ vendor: Request payment
                                                          ▼
                                     [Budget & Payments › Approval queue]
                                     approve (limit check) → pay (UPI/card/NB/EMI)
                                     → funds HELD → confirm milestone → RELEASED
                                     → vendor payout (commission shown)
```

## Screens

| Screen | Route | Answers "done / next / at risk" with |
|---|---|---|
| Landing + role switcher | `/` | Resume an existing wedding or start a new one; switch to the vendor or admin view |
| Onboarding wizard | `/onboarding/[id]?step=n` | Progress bar, autosave per step, skip where allowed |
| Dashboard | `/w/[id]` | Progress ring, budget bar, countdown, next 5 actions, risk alerts, upcoming payments, RSVP summary, per-event cards |
| Vendor Hub | `/w/[id]/vendors/[category]` | Category tabs; decision bar; discovery + filters + compare; lead modal; my leads and quotes |
| Budget and Payments | `/w/[id]/budget` | Planned / committed / paid / balance per bucket, overrun alerts, approval queue, ledger, side split, CSV export |
| Guests | `/w/[id]/guests` | Guest list, guests × events matrix, add/import, AI call campaign (simulated) with outcomes |
| Timeline / Checklist | `/w/[id]/checklist` | Tasks grouped by month before the wedding, overdue first, rituals and samagri per event |
| Vendor Portal | `/vendor` → `/vendor/[vendorId]` | Lead inbox with SLA timer, quote builder, bookings, payment requests, payouts |
| Admin | `/admin` | Vendor verification queue, marketplace metrics (GMV, take, leads, SLA breaches) |

## Mobile-first rules
* Single column under 768 px; the bottom tab bar holds Home, Vendors, Budget, Guests, Tasks.
* Every list row puts its primary action at thumb reach (right-aligned button).
* Desktop gets a left sidebar and two-column workspace pages.
