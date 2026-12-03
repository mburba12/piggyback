# Piggyback — Architecture

> **Piggyback on trips already happening.** Every design decision here starts from one fact:
> the runner was going anyway. Piggyback sells the *unused capacity* of an existing trip —
> it does not dispatch drivers. There are no driver accounts, no delivery zones, no
> on-demand matching. A trip exists first; requests attach to it.

## 1. Domain model

```
Community ──< Subgroup ──< Membership >── User (Member)
    │
    ├──< Group (member-made, PUBLIC | PRIVATE, invite code) ──< GroupMember >── User
    │      (a Trip or OpenRequest with groupId is visible only to the group's members)
    │
    ├──< Trip (runner = a member, kind = STORE | RESTAURANT, capacity = maxSlots)
    │      └──< Order (one requester's piggyback on that trip)
    │              ├── Screenshot (product or order confirmation) → ProductAnalysis
    │              ├── Holding (ledger of authorized / captured / released funds)
    │              ├── VirtualCard (STORE only: merchant + amount + time locked)
    │              ├── HandoffToken (one-time QR secret)
    │              └──< Rating (both directions)
    │
    └──< OpenRequest ("Need Advil — Target — tonight")
           └── when a member accepts → a one-slot Trip + Order (standard flow)
```

* **Member is the only user type.** `role` exists only for platform staff (`ADMIN`).
* **Community → Subgroup** is a 2-level hierarchy with unlimited rows at each level. Every
  trip and request is scoped to a community; feeds show the viewer's community, and
  subgroup (shown as "area") is a "same building" proximity signal.
* **Groups** are many-to-many, member-made circles inside a community. Visibility is applied in one
  place (`visibleTo()` / `canSee()` in `src/lib/groups.ts`) for feeds, detail pages, joining and
  accepting. Private groups are joined only via invite link (`/join/<code>`).
* **Open requests are trips in reverse.** Accepting one creates a single-slot trip owned by
  the accepter and an order for the requester, so every downstream rule (holding, card,
  QR, ratings) has exactly one implementation.

## 2. Order state machines

**Store order**

```
PENDING_ANALYSIS → AWAITING_PAYMENT → PAID (funds in holding, card issued)
  → SHOPPING → FOUND | NOT_FOUND | ALT_PROPOSED → (ALT_APPROVED | ALT_REJECTED)
  → RETURNING ("Back and Ready") → DELIVERED (QR scanned) → COMPLETED (funds settled)
  CANCELLED / REFUNDED / DISPUTED are terminal side-exits.
```

**Restaurant order** (Piggyback never pays the restaurant)

```
AWAITING_PAYMENT (runner fee + platform fee only) → PAID → PICKED_UP
  → RETURNING (ETA) → DELIVERED (QR) → COMPLETED
```

Transitions live in `src/lib/orders/stateMachine.ts`; every transition checks the actor
(runner vs. requester vs. admin) and writes an `OrderEvent` row (audit trail).

## 3. Money

| | Store | Restaurant |
|---|---|---|
| Runner fee | 1–3 items $4 · 4–8 $6 · 9–15 $8 · 16+ $10 + $0.50/item over 16 | standard $4 · large $6–$8 |
| Platform fee | $2 + 5% of merchandise estimate | $2 flat |
| Merchandise | authorized at the AI **spending cap**, captured at actual spend | never touched |

`src/lib/pricing.ts` is pure and unit-tested. All money is stored as **integer cents**.

### Holding

Holding is a **ledger + payment-provider authorization**, never a pooled balance account:

1. On join, a PaymentIntent is created with `capture_method=manual` for
   `cap + runnerFee + platformFee` (store) or `runnerFee + platformFee` (restaurant).
2. `Holding` records `AUTHORIZED`.
3. On QR confirmation: capture `actualSpend + runnerFee + platformFee`; the uncaptured
   remainder is released automatically by the provider. Runner fee is paid via a Stripe
   Connect transfer to the runner's Express account. Status → `CAPTURED` → `SETTLED`.
4. Cancel / reject-alternative / not-found: cancel the intent → `RELEASED`.

### Virtual cards (store trips only)

`CardIssuer` interface → `StripeIssuingProvider` | `SimulatedCardProvider`.
A card is issued **per order** at payment time with:

* `spending_limit = authorized cap` (per-authorization and all-time),
* `allowed_merchant_categories` derived from the store (e.g. Target → `general_merchandise`,
  Walgreens → `drug_stores_and_pharmacies`, Home Depot → `hardware_stores`),
* `expires_at = trip departure + 4h` enforced by our authorization webhook
  (`issuing_authorization.request` → decline after expiry or wrong merchant name),
* card is provisioned to the runner's Apple Pay / Google Pay wallet via Stripe's push
  provisioning; the PAN is never shown in our UI except through Stripe Elements.

Card is **cancelled** on delivery, cancellation or expiry. Actual spend comes from the
captured issuing transactions and drives the holding capture amount — so the runner never
spends their own money and the requester never pays more than they authorized.

## 4. AI product analysis

`ProductAnalyzer` interface → `ClaudeProductAnalyzer` | `HeuristicAnalyzer`.

* Claude (`claude-opus-5-5`) receives the screenshot as an image, the optional URL and
  notes, and the store; it uses the server-side `web_search` tool to check current
  pricing, and returns structured JSON (product name, brand, size, price on screenshot,
  expected low/high, recommended cap, confidence). Refusals fall back to the server-side
  fallback model.
* **Cap policy** (deterministic, in code — not left to the model):
  `cap = ceil(max(expectedHigh, screenshotPrice) × 1.10 + estimated sales tax 8%)`,
  rounded up to the dollar. Low-confidence results go to the requester for confirmation.
* Restaurant order screenshots are parsed for restaurant name, order number and pickup
  name, and compared with the trip's restaurant (mismatch = blocked).

## 5. QR handoff

When the order is `RETURNING`, the requester's app shows a QR code containing
`orderId.nonce.signature` (HMAC-SHA256 with `QR_SECRET`, 10-minute TTL, regenerated on
open). The runner's scanner posts it; the server checks signature, expiry, that the
scanner is the order's runner, and that the nonce was not used, then marks `DELIVERED`
and settles funds in a single transaction. A short numeric fallback code is shown under
the QR for when a camera isn't available.

## 6. Application architecture

```
Next.js (App Router, React Server Components)
  ├─ src/app/(member)/…      Trips feed, Requests feed, trip/order pages, profile
  ├─ src/app/admin/…          Admin dashboard (role-gated in middleware + server)
  ├─ src/app/api/…            Route handlers: webhooks, uploads, QR verify
  ├─ src/lib/actions/…        Server actions (mutations) — zod-validated
  ├─ src/lib/{pricing,holding,cards,ai,qr,auth}  Domain services
  └─ prisma/schema.prisma     SQLite locally, PostgreSQL in production
```

* **Auth:** email + password (bcrypt), signed session cookie (JWT via `jose`, HttpOnly,
  SameSite=Lax). Verified accounts: `.edu` / community email-domain match marks
  `emailVerified`; production adds email OTP. Admin is a role, not a separate app.
* **Uploads:** stored through a `BlobStore` interface — local disk in dev, S3/R2 in prod.
* **Provider selection:** `STRIPE_SECRET_KEY` → Stripe payments + Issuing, otherwise the
  simulator; `ANTHROPIC_API_KEY` → Claude analysis, otherwise heuristic. The simulators
  write the same ledger rows so the whole flow is exercisable without accounts.

## 7. Trust & safety

Verified accounts · community membership required to see feeds · transaction history
(OrderEvent) · holding (no runner float) · card spending controls · QR-confirmed handoff ·
two-way ratings · reports → disputes (admin can refund / release / suspend) · suspended
users are blocked at session load.

## 8. Production deployment

Current setup (day-to-day steps in **docs/OPERATIONS.md**):

* **App:** Vercel (project `piggyback-jmsz`), deployed from GitHub `main`.
* **DB:** Neon PostgreSQL. Schema changes go through reviewed SQL in `prisma/sql/`, never
  `prisma db push` (Neon also holds the `zip_codes` import table that Prisma doesn't know about).
* **Communities:** 41,711 US ZIP areas (slug `zip-XXXXX`, one "General" subgroup each) plus
  schools and places. Search: `/api/community-search`.
* **Blobs:** screenshots in the Postgres `Upload` table (Vercel has no writable disk). Move to
  S3/R2 with signed URLs when storage grows.
* **Stripe:** Connect (Express) for runner payouts, Issuing for cards, webhooks at
  `/api/webhooks/stripe` (`payment_intent.*`, `issuing_authorization.request`,
  `issuing_transaction.created`). Issuing requires a Stripe Issuing-approved account.
* **Jobs:** Vercel Cron calls `/api/cron` daily (`vercel.json`, `CRON_SECRET`): Friday payouts,
  request expiry, backups. Each job runs once per key (JobRun table).
* **Observability:** structured logs + Sentry; OrderEvent is the business audit log.
* **Scaling:** every query is community-scoped and indexed on `(communityId, status,
  departureAt)`; communities can be sharded later without changing the model.
