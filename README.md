# Piggyback

**Piggyback on trips already happening.** A community marketplace where members who are
already going to Target, Walmart, Chick-fil-A… bring things back for neighbors and earn a
runner fee. Every user is a *Member*. Any member can post trips, join trips, post requests
and fulfill requests.

This is a phone app, built as an installable web app (PWA). Open it in a phone browser and
use **Add to Home Screen**, and it runs full-screen like a native app. On a computer the same
site shows a left sidebar and wider pages.

**Live:** Vercel + Neon PostgreSQL. Deploying, database changes and backups: **docs/OPERATIONS.md**.

### Accounts and money, in short
* **Browser** (email verified) can look around. **Verified Member** (plus a connected payment
  account) can order, run trips and earn. Card and bank details stay with Stripe.
* Customers **pay when they order**; runners only see paid requests.
* Runners' earnings are available **24 hours** after delivery. Cash out free every **Friday**, or
  instantly for **1% (min $0.50)**.
* Argon2id passwords, email codes, lockout after 5 wrong passwords, block/report, fraud flags,
  admin review queue, audit log. Details: DECISIONS.md 71–95.

## See it running

```powershell
.\Start-Piggyback.ps1
```

Then open **http://localhost:3400**.

### On your phone
Open **http://localhost:3400/phone** on the PC (or tap "📱 Open on your phone" on the login
page). Scan the QR code with your phone's camera, or type the link it shows. The phone must be on
the same Wi-Fi. If Windows asks whether to allow Node.js on the network, click **Allow**.

### Demo .exe for anyone
```powershell
npm run build:installer
```
This creates `dist\Piggyback-Demo-Setup.exe` (~44 MB). Anyone with that file can install it
without admin rights and click **Piggyback Demo** in the Start menu. It bundles Node.js and
demo data and opens the phone QR page. Nothing else is needed.

| Demo account (password `piggyback123`) | Role |
|---|---|
| `ava@olivet.edu` | requester, has history |
| `jordan@olivet.edu` | runner, Target trip leaving soon |
| `sam@olivet.edu`, `riley@olivet.edu` | more members |
| `casey@gmail.com` | Browser account (no payment account yet) |
| `admin@piggyback.test` | admin dashboard at `/admin` |

### 2-minute demo script
1. Sign in as **Ava**. On **Trips**, open *Target trip*. Upload any product screenshot and add
   notes like `Tide Pods 42ct $17.99`. Tap **Analyze and continue**, then **Pay into holding**.
2. Sign out (Me tab), then sign in as **Jordan**. Open the Target trip and tap **I'm leaving now**.
   On Ava's request, tap **Found it**, then **Tap card to pay** (test-mode card swipe), then **Back and ready**.
3. Sign in as **Ava**. The order shows a **QR code** and a 6-digit code.
4. Sign in as **Jordan**. On the order, enter the 6-digit code, or open **Scan QR** on a phone.
   Funds settle: Ava is charged actual spend + fees, the rest is released, and Jordan earns $4.
5. Both rate each other. Sign in as **admin** to see payments, cards, ledger, users and disputes.

To reset demo data, run `.\Start-Piggyback.ps1 -Reset`.

### Groups
Tap **Groups** on the Trips screen, or **My groups** on Me. Any member can create a group inside
their community:
* **Public**: listed for everyone in the community to join.
* **Private**: hidden; people join only with the invite link (Copy / Share / Text / QR on the group page).

When posting a trip or request, **Who can see this?** limits it to one group. Demo: Ava owns the
private *UP Roommates* group (with Riley's Aldi trip that only they see). Jordan owns the public
*Olivet Runners Club*.

### Food orders must be prepaid
Requesters order **and pay** in the restaurant's app, then upload the confirmation and tick
"I already paid". With an Anthropic key, the screenshot must show the payment ("Paid with Visa
•••• 1234"). "Pay at pickup" or no visible payment is rejected. Offline, the requester's
checkbox is used and the runner sees "not checked automatically". If the restaurant still says
it's unpaid, the runner taps **"It isn't paid — I'm not paying"**. The order is cancelled, the
requester pays only the runner fee, and an admin report is filed.

## Turning on the real integrations

Everything works offline in **test mode**. Add keys to `.env` to go live:

| Setting | Effect |
|---|---|
| `ANTHROPIC_API_KEY` | Screenshot OCR, product identification and live price search with Claude (`claude-opus-5-5` + web search), plus reading restaurant order confirmations. Without it, a heuristic estimate is made from the price typed in notes. |
| `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET` | Real holding (PaymentIntents with manual capture), Stripe Connect runner payouts, and **Stripe Issuing** virtual cards locked by merchant category, amount and time. Webhook: `/api/webhooks/stripe`. Issuing needs a Stripe account approved for Issuing. |

## Commands

| | |
|---|---|
| `npm run dev` | dev server on port 3400 (LAN-visible) |
| `npm test` | unit + full-flow integration tests (wipes `TEST_DATABASE_URL`, a separate Postgres DB) |
| `npm run build` | production build |
| `npm run db:setup` | create the tables in your **local** Postgres and load demo data. Never against Neon. |

## Where things are

* `docs/OPERATIONS.md`: local setup, Vercel settings, Neon schema changes, cron, backups
* `docs/ARCHITECTURE.md`: domain model, state machines, money flow, cards, AI, QR, deployment
* `DECISIONS.md`: every product and engineering decision made while building
* `src/lib/pricing.ts`: fees and spending-cap policy (pure, tested)
* `src/lib/orders/service.ts`: the whole order lifecycle
* `src/lib/payments`, `src/lib/cards`, `src/lib/ai`: provider interfaces (real + test mode)
* `src/app/(member)`: phone screens · `src/app/admin`: admin dashboard
* `prisma/schema.prisma`: data model
