# Admin guide

Open **Admin** in the top bar (`/admin`).

## Vendor verification
Unverified vendors appear in discovery as "Verification pending". Couples cannot share their
contact with them (`requireVerifiedForLeads` in `config/vendor-categories.json`). Before you
press **Verify**, check the vendor's GST certificate, PAN, bank account (penny drop) and portfolio.
Every verification is written to the audit log.

## Disputes
When a couple raises a dispute on a held payment, it appears under **Disputes**. The money stays
held. **Release to vendor** pays out (minus commission and fee); **Refund couple** returns it.
Only admins can resolve disputes (`ACTION_ROLES` in `src/domain/payments.ts`).

## Metrics
* **Lead → booked**: share of leads that converted.
* **Late responses (24h)**: open leads that are still at Sent or Seen after their 24-hour deadline.
* **Booked value (GMV)**: sum of confirmed booking contracts.
* **Platform revenue**: commission + transaction fee on released payments.

## Content changes (no deploy needed for data)
| Change | File |
|---|---|
| Add or rename a community / regional style | `config/taxonomy.json` |
| Events, rituals, samagri, tips for a tradition | `config/templates/<tradition>.json` |
| Checklist items common to every wedding | `config/checklist-common.json` |
| Vendor categories, lead times, budget buckets and default split | `config/vendor-categories.json` |
| Commission, fees, SLA hours, approval limit, milestone schedule | `config/vendor-categories.json` → `marketplace` |
| Cities, price index, festival and avoid windows | `config/cities.json` |

After editing a template, run `npm test`: the template tests check the Hindu/Muslim regional overrides and the interfaith merge.

## Audit log
Every create, update, lead move, payment transition and AI tool call is recorded with the actor,
action and entity. The console shows the latest 25 entries; the full log is in `audit` in the store.
