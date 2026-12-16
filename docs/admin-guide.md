# Admin guide

The console is at `/admin`. There are two modes:

* **Demo admin** (opened from Viewing as → Admin in a sample wedding): sample weddings and sample
  vendors only. It never shows real couples, feedback contact details or phone numbers. Turn it off
  with `SHAADI_DEMO_ADMIN=off`.
* **Admin** (set `ADMIN_KEY` in the hosting environment, then sign in on `/admin` with it): every
  wedding, feedback triage, and support view of any workspace. Phone numbers stay masked. The
  session lasts 12 hours. Opening a couple's workspace in support view is read-only and every view
  is written to the audit log.

## Tabs
* **Overview**: new and active weddings, onboarding completion, activation (onboarded within 7 days
  plus two of: 10 guests, a vendor contacted, a vendor finalized, a family member invited), leads,
  RSVPs, simulated call campaigns, feedback; the funnel from onboarding to first RSVP; marketplace
  numbers (test money); feature usage. All from our own event table, with no names or numbers.
* **Users**: one row per wedding, with a click-to-open timeline in plain language.
* **Feedback**: filter by type or status, set a status, publish good ideas to the public board at `/ideas`.
* **Vendor verification**: tick each document, then approve, or reject with a reason the vendor will see.
* **Disputes**: the payment's timeline, then Release to vendor or Refund the couple.
* **Payments log**: with a Test filter. Everything is test money until a payment partner is live.
* **Audit log**: readable sentences ("Rajesh Kapoor chose approve on a payment (Ananya & Rohan)").
* **Listings**: public listings couples shortlisted and invite requests.

## Content changes (data, no code)
| Change | File |
|---|---|
| Communities and regional styles | `config/taxonomy.json` |
| Events, default times, run-of-show blocks, rituals, tips, alcohol rule | `config/templates/<tradition>.json` |
| Common checklist | `config/checklist-common.json` |
| Vendor categories (required or optional, singular and plural names), budget buckets | `config/vendor-categories.json` |
| Commission, fees, GST on fees, approval limit, two-person threshold, payment policy text | `config/vendor-categories.json` → `marketplace` |
| Menu items, templates, per-plate costs, bar packages | `config/menus.json` |
| Cities, price index, festival windows (approximate) | `config/cities.json` |
| Pincode areas and centroids | `config/pincodes.json` |
| Marriage registration steps | `config/registration.json` |

Run `npm test` after editing a template or the menu file.

## Sample data
The sample weddings are shared by everyone. They reset themselves weekly, and **Reset demo** in the
Demo panel resets them at once. Real weddings are never touched by a reset.
