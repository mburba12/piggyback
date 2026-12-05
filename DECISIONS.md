# Decisions log

You asked me to make every call myself and list them. Here they are, grouped and ordered by
how much they matter. Anything marked **(revisit)** is a reasonable default you may want to
change.

## Product

1. **Phone app = installable web app (PWA), not a native app store build.** One codebase runs
   on iPhone and Android today, installs to the home screen, and uses the phone camera for
   screenshots and QR scanning. A native shell (Expo/Capacitor) can wrap the same backend
   later for App Store presence and push notifications. **(revisit before launch)**
2. **Open requests become trips.** When a member accepts "Need Tide Pods", Piggyback creates a
   one-slot trip owned by the accepter and reserved for the requester. The requester then
   adds the screenshot and pays, so there is only one implementation of holding, cards, QR
   and ratings. Nothing is charged when a request is posted.
3. **Feeds are scoped to your community.** Your subgroup (hall/building) is shown on every
   trip and request as a proximity signal, not as a filter.
4. **One home community per member** in the MVP (the schema keeps `Membership` separate, so
   multi-community is a small change). **(revisit)**
5. **Quantity of the screenshotted product = item count** for runner-fee tiers. One
   screenshot = one product line. Multi-product baskets would add order line items. **(revisit)**
6. **Store runner fee 16+ items:** $10 + $0.50 per item past 16 (spec said "$10+").
7. **Large restaurant order:** a checkbox for a $7 runner fee (spec said $6–$8; $7 is the midpoint).
8. **Platform fee is recomputed on actual spend** at settlement and is never higher than quoted.
9. **Requesters can cancel** (full release) until the trip leaves. Unpaid joins are dropped
   when the runner taps "I'm leaving now".
10. **Rating is optional and editable**, 1–5 stars plus a comment, both directions, only after completion.
11. **Disputes** can be opened on returning, delivered or completed orders. **Reports** can be
    filed on any counterpart. Both go to the admin queues.
12. **Verified account = email domain matches the community's domain** (e.g. `@olivet.edu`).
    Admins can verify manually. Email OTP is listed for production. **(revisit)**

## Money

13. **All money is integer cents.**
14. **Holding is an authorization hold, not a Piggyback wallet.** Stripe PaymentIntent with
    `capture_method=manual`: capture actual spend + fees on QR confirmation, and the rest is
    released automatically. This avoids Piggyback keeping customer funds (money-transmitter exposure).
15. **Spending cap is set by code, not by the AI:** `max(expected high, screenshot price) × qty
    × 1.10 buffer × 1.08 tax`, rounded up to the dollar. The AI only estimates the price range.
16. **Hold amount = cap + runner fee + platform fee.** The requester sees both the estimated
    total and the max hold before paying.
17. **Restaurant orders hold only runner fee + platform fee.** Piggyback never pays restaurants.
18. **Runner payout = Stripe Connect transfer** on settlement. The simulator records it in the ledger.
19. **Every money movement writes a ledger row** (authorize, capture, merchant spend, runner
    payout, platform fee, release, refund), visible in admin under Orders & payments.

## Virtual cards

20. **Stripe Issuing** is the production provider (Marqeta and Lithic fit the same `CardIssuer` interface).
21. **One card per store order** (not per trip), so each card's limit equals exactly what that
    requester authorized and spend maps 1:1 to an holding.
22. **Three locks:** merchant category (via Stripe spending controls), amount (per-authorization
    and all-time limits = cap), and time (expires departure + 4 h). A real-time authorization
    webhook also checks the merchant *name* and expiry.
23. **Card is cancelled** on delivery, cancellation, not-found, rejected alternative, or admin freeze.
24. **Test mode has a "Tap card to pay" simulator** that runs the same approve/decline logic
    (wrong store, over cap and expired are all declined).

## AI analysis

25. **Claude `claude-opus-5-5`** with the image, the server-side **web search** tool for live
    prices, JSON-schema structured output, and server-side refusal fallback. Streams so long
    searches don't time out.
26. **Offline fallback is a heuristic**, which reads a price typed in notes (±10% range) and is
    clearly labeled "Estimate". The flow never blocks on AI.
27. **Restaurant screenshots are checked against the trip's restaurant** when Claude is on. A
    mismatch blocks the join. Typed order # and pickup name are the fallback.
28. **Low-confidence analyses are shown with a warning pill**, and the requester still approves the total.

## QR handoff

29. **Signed one-time token** `pb1.orderId.nonce.expiry.HMAC`, valid 10 minutes, auto-refreshed
    while the screen is open, marked used on first scan.
30. **Only that order's runner can redeem it**, and only while the order is "Back and ready".
31. **6-digit backup code** under the QR, because phone cameras need HTTPS and some runners won't want to scan.
32. **Scanner uses jsQR** (works on iPhone Safari, which lacks the BarcodeDetector API).

## Engineering

33. **Next.js 15 (App Router) + React Server Components + server actions**, so one deployable
    holds the UI and API. TypeScript everywhere; zod validation on inputs.
34. **Prisma with SQLite locally, PostgreSQL in production** (one-line provider change).
    Status columns are strings validated in code so the schema works on both.
35. **Prisma "client" engine + better-sqlite3 adapter.** Your PC is Windows on ARM64, where
    Prisma's native query engine doesn't load. This setup avoids that and also works on x64.
36. **Database reset script only deletes `prisma/dev.db`.** Prisma blocks AI agents from running
    `db push --force-reset`, so `npm run db:setup` deletes the local SQLite file and recreates
    it instead. It refuses to run against any non-local `DATABASE_URL`.
37. **Auth:** email + bcrypt password, HS256 JWT in an HttpOnly SameSite=Lax cookie, 30 days.
    Suspended users are redirected at every page load.
38. **Screenshots are private:** served only to the requester, the runner or an admin.
39. **Live updates by polling** (refresh every 8 s while an order screen is visible) instead of
    websockets. That's simple, and enough at campus scale. **(revisit: push notifications)**
40. **In-app notifications** for every state change. Web push / SMS hooks into `notify()`.
41. **Admin is a role, not a separate app**, at `/admin`, and desktop-friendly. It covers users
    (suspend, verify, admin), communities and subgroups, trips, requests, orders/payments +
    ledger, virtual cards (freeze), ratings (hide), reports, disputes (refund / side with runner / dismiss).
42. **Suspending a user** cancels their open trips and requests and releases affected holds.
43. **No CSS framework**: one hand-written stylesheet, light and dark mode, safe-area aware, bottom tab bar.
44. **Tests:** unit tests for pricing, QR and card rules, plus integration tests that run the full
    store, restaurant and open-request flows (including tamper, reuse, wrong-runner and
    over-cap cases) against a throwaway SQLite DB.
45. **Built in its own folder** (`..\piggyback`), separate from FlowForge, with its own git repo.
46. **Port 3400**, bound to your LAN so your phone can open it.

## Round 2: holding, the .exe demo, phone testing

47. **"Escrow" → "holding" everywhere**, including database model and column names
    (`Holding`, `holdingId`), so code and UI use one word.
48. **The .exe is an installer (Inno Setup), not a single portable exe.** Bundling Node.js plus the
    app needs ~230 MB unpacked. An installer compresses that to ~44 MB, gives Start-menu and desktop
    shortcuts and a clean uninstall, and starts fast. A self-extracting portable exe would unpack
    on every launch.
49. **Per-user install, no admin rights**, into `%LOCALAPPDATA%\Programs\Piggyback Demo`.
50. **Windows x64 build.** It also runs on Windows on ARM (like your PC) through emulation, so
    one file works for everyone.
51. **Demo data lives in `%LOCALAPPDATA%\Piggyback Demo`**, separate from the program, and the
    uninstaller removes it.
52. **Fresh demo data automatically when it is older than 12 hours**, because demo trips are
    "leaving in 45 min". There is also a **"Reset Piggyback demo data"** Start-menu shortcut.
53. **Random session/QR secrets per install**, created on first launch. No shared secret ships in the exe.
54. **The demo is test mode only.** Stripe is always off. Claude analysis turns on only if
    `PIGGYBACK_ANTHROPIC_API_KEY` is set on that PC.
55. **Port 3400, falling back to 3401–3419** if something else is using it.
56. **Phone testing via a `/phone` page with a QR code + tappable link** to the PC's Wi-Fi address.
    The launcher opens it automatically, and the login page links to it. It is **same-Wi-Fi only**:
    no public tunnel, so the demo is never exposed to the internet.
57. **Login cookie is `Secure` only over HTTPS** (detected via `x-forwarded-proto`, or forced with
    `COOKIE_SECURE=true`). Before, a production build always set it Secure, so on
    `http://<pc-ip>:3400` the browser dropped the cookie and every click bounced back to the login
    page. Production behind HTTPS still gets Secure cookies.

## Round 3: food must be prepaid

58. **Two layers of proof that food is paid.** The requester must tick "I already paid in the app"
    every time. When Claude reads the screenshot, it must also show completed payment. A total
    alone doesn't count. "Pay at restaurant", a balance due, or no visible payment is rejected, and
    the message quotes the text it saw.
59. **Offline / no API key:** the checkbox alone is accepted, and the runner sees an amber
    "confirmed by requester (not checked automatically)" badge instead of the green "verified" one.
60. **The runner never pays for food.** At the counter, "It isn't paid — I'm not paying" cancels the
    order. The requester is charged only the runner fee (the runner still made the trip). The
    Piggyback fee is waived and released, and an admin report is filed automatically. The requester
    is told this up front and can dispute if the restaurant made a mistake.
61. **Prepay warnings everywhere a requester commits:** the trip join form, the restaurant request
    form, the "request accepted" notification, and the payment step.

## Round 4: member groups

62. **"Groups" are member-made groups inside a community** (friends, a floor, a club). A member can
    be in many. The existing admin-made halls/buildings are now called **"areas"** on screen so the
    two don't get confused.
63. **Public:** listed in Groups for everyone in the community to join. **Private:** not listed; joined
    only through the invite link. A private group's page is a 404 for non-members.
64. **Who can share the link:** for public groups, any member; for private groups, only the owner.
    The owner can make a new link at any time, which kills the old one.
65. **Invite links are unguessable** (12-character random code) and work signed out: they lead
    through sign-up or sign-in and the community picker, then back to the join page. Only
    same-site `next` paths are honored, so the links can't redirect elsewhere.
66. **Groups stay inside one community** (one home community per member). An invite from another
    community explains this and offers to switch.
67. **Posting to a group:** trips and requests have an optional group. Only members see them, in
    feeds and on the detail page, and only members can join or accept them. A trip created by
    accepting a group request stays in that group.
68. **Owner controls:** switch public/private, new invite link, remove members, delete the group.
    Deleting cancels the group's open posts rather than making them public. It is blocked while
    an order is in progress. Owners can't leave their own group. Each member can own up to 20 groups.
69. **Invite link address:** `PUBLIC_URL` in production. Locally, a `localhost` address is swapped for
    the PC's Wi-Fi address so a texted link opens on a phone.
70. **Demo installer refreshes data when a new version is installed** (fingerprint of the database
    layout), so updates never start on an old, incompatible database.

## Payments & security (Payment & Security Master Plan)

71. **Two account types.** *Browser*: email verified, no payment account; can look at everything
    (trips, requests, groups, profiles) but can't order, accept, post or earn. *Verified Member*:
    email verified + one payment account connected. One connection does both jobs (how you pay
    and how you get paid), so there's a single "Connect" step instead of two.
72. **Stripe holds every card and bank number.** The database keeps only Stripe IDs (`cus_`, `pm_`,
    `acct_`) and a display label ("Visa debit •••• 4242"). No card numbers, CVV, bank/routing
    numbers or SSNs, ever. Admins can't see what isn't stored.
73. **The customer pays up front.** An order is charged in full when placed (store: spending cap +
    fees; food: runner + platform fee only). A request is a DRAFT until paid and is shown to
    runners only once PAID, so a runner never shops for an unpaid order.
74. **Idempotent charges.** Each charge uses the key `pay-<order>-<attempt>`; a double tap or a
    retried request returns the same charge. Bank debits that are still clearing show as
    PROCESSING and the order waits.
75. **Unused money is refunded at settlement** (store orders that cost less than the cap, cancelled
    orders, expired requests). Refunds go back to the original payment method.
76. **Runner earnings, not instant transfers.** Delivery credits the runner fee to the runner's
    earnings ledger. It becomes available **24 hours** after delivery (review window for problems).
    A dispute or chargeback freezes earnings still in review.
77. **Two ways to cash out.** Free **weekly payout every Friday** (whole available balance, 9 AM
    server time), or **instant cash out** to a debit card for **1%, minimum $0.50**. Minimum
    cash out $1.00. A repeated request key returns the same payout (no double withdrawals).
78. **Append-only money records.** Order money lives in LedgerEntry (CHARGE, MERCHANT_SPEND,
    RUNNER_EARNING, PLATFORM_FEE, REFUND, CHARGEBACK); member money in WalletEntry (EARNING,
    WITHDRAWAL, INSTANT_FEE, WITHDRAWAL_RETURNED, REVERSAL, ADJUSTMENT). Corrections are new
    rows, never edits or deletes. A failed payout adds WITHDRAWAL_RETURNED.
79. **New vs trusted accounts.** New: 3 active orders, 3 active runs, $100/day instant, $500/week.
    Trusted (5 completed + 14 days old + no open fraud flags, or an admin override): 10 / 10 /
    $500 / $5,000. Over-limit payouts wait for admin review instead of failing.
80. **Passwords:** Argon2id (OWASP settings) via hash-wasm, which runs on every platform without a
    compiler. Old bcrypt hashes still work and are upgraded on the next login.
81. **Email verification** with a 6-digit code (15 min, 5 tries). Codes go through Resend when
    `RESEND_API_KEY` is set; otherwise they're shown on screen (dev, or production with
    `DEMO_MODE=true` only).
82. **Lockout:** 5 wrong passwords lock the account for 15 minutes. Unknown emails take the same
    time to answer, so attackers can't probe which emails exist.
83. **Sessions** carry a version number. Changing the password, or "Sign out everywhere", bumps it
    and every other device is signed out. Cookies are httpOnly, SameSite=Lax, Secure on HTTPS.
84. **Block and report.** Blocking hides each other's trips and requests and stops orders between
    the two. Reports go to the admin review queue.
85. **Fraud flags** (shown in Admin → Review queue): many orders in a short time, many
    cancellations, several accounts from the same device/IP, unusual payouts (3+ instant cash
    outs in a day, or a big cash out within 48 hours of changing payout details).
86. **Audit log** of sign-ins, lockouts, password and email changes, payment connections,
    withdrawals and every admin action. Read-only in the app.
87. **Backups.** On Postgres (production): Neon's point-in-time restore, retention set to 30+ days.
    Self-hosted SQLite: encrypted (AES-256-GCM) daily copies kept 35 days. See docs/OPERATIONS.md.
88. **Scheduled jobs** (Friday payouts, request expiry, backups) run once per key in JobRun, so two
    servers or a restart can't pay twice. Vercel: a daily cron calls `/api/cron` (vercel.json);
    elsewhere an in-process timer runs them every 5 minutes.

## Communities, Postgres and Vercel (after the move to Neon)

89. **Signup asks only for the community** (school, city or ZIP), with type-ahead search. The member
    is put in the community's **General** subgroup automatically. Subgroups stay in the data model
    (nothing removed) and "General" is hidden wherever a subgroup would be shown.
90. **Search ranking:** exact ZIP or name first, then schools/places starting with the text, then
    other named places, then ZIP areas. Case-insensitive; several words must all match; at most
    12 results; 250 ms debounce; out-of-order responses are ignored.
91. **Admin pages never load all 41k communities**: they search, or list schools/places and
    communities with members, 50 at a time.
92. **Screenshots are stored in Postgres** (Upload table, 6 MB max) because Vercel has no writable
    disk. `UPLOADS_DIR` switches back to local disk. Move to S3/R2 when storage grows.
93. **Schema changes to Neon go through reviewed SQL files** in `prisma/sql/`, never `prisma db
    push` (it wanted to drop the `zip_codes` and `playing_with_neon` tables).
94. **Tests use their own Postgres database** (name must contain "test"; the test setup refuses
    anything else), so a test run can never wipe production.
95. **The seed only fills an empty database**: it exits if any users exist.

## Spec v2: holds, GPS, receipts, admin, brand (Master Specification + payment flow document)

96. **Card payments are authorization holds, not charges.** At order time the card gets a hold of
    price limit + estimated tax + runner fee + Piggyback fee ("Place order & authorize up to $X").
    At delivery Piggyback captures only the real amount (receipt spend + runner fee + recalculated
    fee) and Stripe releases the rest, so customers never wait for refunds. Ledger: `CHARGE`
    (hold placed), then `RELEASE` for the unused part. Recommendation followed from the spec.
97. **Bank (ACH) payments stay charge-then-refund**, because bank debits can't be put on hold.
    `Holding.captureMethod` is `MANUAL` (hold) or `AUTOMATIC` (charge); everything else is shared.
98. **The internal status name stays `CHARGED`** for "money secured" (hold or charge) so reports,
    limits and tests keep working; the screens say "Hold placed" for holds.
99. **Card holds expire after about 7 days at Stripe.** If Stripe voids an open hold
    (`payment_intent.canceled`), the order is cancelled and the customer notified. Requests that
    wait for a runner longer than that should be re-authorized (future work).
100. **Orders lock when the runner checks in at the store** ("I'm at the store", GPS recorded).
     After that, the customer can't cancel or change the order (already true once the trip left;
     now also enforced at arrival). The runner shops in join order: first come, first served.
101. **Live GPS for customers.** While a trip is active, the runner's trip page shares its position
     every ~15 s (screen kept awake). Customers see the runner and trail on a map on their order
     page (refreshes every 10 s) until delivery. Only that order's customer, the runner and admins
     can see it. Points are kept (TripLocation) for disputes. Background tracking needs the native
     app; a browser stops GPS when the page is closed.
102. **Maps cost $0:** Leaflet + OpenStreetMap tiles, no API key. The admin map uses the same tiles
     darkened with CSS. At real traffic, move to a paid tile plan (MapTiler or Stadia, free tiers
     first) to follow OpenStreetMap's tile policy.
103. **A receipt is required before "Back and ready"** on store trips (one per trip). Checks:
     merchant name, printed time vs trip time, GPS within 800 m of the store check-in, total within
     2% (min 50¢) of what the virtual cards spent, and every order matched to a receipt line. Any
     failed check marks it FLAGGED for admin review (Admin → Receipts, or the terminal) but doesn't
     block the delivery.
104. **Tax is split across orders by each order's share of the merchandise**, rounded so the parts
     add up to the exact receipt tax (`allocateTax`).
105. **OCR/AI at the lowest cost** (details: docs/AI-COSTS.md):
     receipts → one Claude Haiku 5.5 vision call (OCR + structured fields, ≈ $0.0005 each);
     receipt line → order matching → plain word matching on the server ($0);
     product screenshot price checks → Claude Opus 5.5 with web search (needs current prices);
     no key → manual totals and the offline estimate. No separate OCR service (Google Vision,
     Textract) is needed: they cost more per receipt and still need a model to structure the text.
106. **One virtual card per store trip** (spec; chosen by you over per-order cards). Issued when
     the runner taps "I'm leaving now", limited to the sum of the paid orders' price limits, locked
     to the store and a time window. One checkout, one tap. When an order drops out its price limit
     comes off the card; the card is cancelled once no order still needs it. The receipt splits the
     spend: typed price per customer, else matched receipt lines, else by each order's estimate;
     tax is split by share. Each order's share over its own limit flags the receipt. Cards issued
     before the switch keep working as per-order cards. Stripe cardholder is reused per runner.
107. **Hidden admin.** Every admin page and admin API returns the normal 404 to anyone who isn't a
     signed-in admin, admin pages are `noindex`, and the member app never links to them (except
     an admin's own profile). The demo-login list no longer mentions the admin account.
108. **Company admin login:** email **or** username on the normal sign-in page (members keep
     using email). The account is created by `npm run admin:create` from environment variables,
     so the password is never in the code or git.
109. **Admin terminal** (Admin → Terminal): a fixed command list (users, orders, refunds, live
     trips, GPS tracks, receipts, fraud flags, payouts, Stripe and AI status, audit log). No shell
     or SQL. Every command is audited; commands that move money or lock accounts need `--confirm`.
110. **Admin overview** in the style of the reference: dark live map of runners, KPIs (delivered
     this month, success rate, orders in transit, delayed, average delivery time), latest order
     with its map, and a 30-day sales chart with Piggyback fees.
111. **Brand: the pig in the cart is the logo** for the company and the app (app icons, sign-in
     pages, sidebar, admin). Colors from the logo: cream background, maroon text, pink brand,
     cart-yellow accent. Icons are regenerated by `node scripts/make-icons.mjs`.
112. **Stripe products** (Admin → Stripe shows what's connected): Payments with manual capture,
     SetupIntents/Payment Element, Connect Express (runner KYC + payouts), Issuing (virtual
     cards), Radar. Webhook events listed there and in docs/OPERATIONS.md.

113. **College starting communities** (`npm run import-colleges`, data in `data/colleges.json`):
     2,312 schools from the federal IPEDS 2024 files: NCAA members 1,094, NAIA 234, community
     colleges 990 (some are in two groups). Community college = public 2-year, or public school
     whose Carnegie class is associate's-level. 50 states + DC only; closed schools and two
     online-only campuses left out. Each is a `UNIVERSITY` community with its ZIP and "City, ST";
     the `.edu` email domain is stored only when no other school on the list shares it. Re-running
     never changes or duplicates an existing community. NJCAA-only private junior colleges are not
     included (not asked for).

114. **Home is a social feed** (style 11, chosen by you): posts for runs people are going on
     ("Jordan is going to Target", Join run, who joined), paid requests ("Ava needs Advil"), and
     runs finished in the last 48 hours. Newest first. Your open orders sit in a strip on top, and
     your groups (plus "+ New group") in a strip below it. Groups already supported public/private
     and invite links (/join/<code>, works signed out); the feed now puts them one tap away.
     Avatars get a color per person. The first tab is now called "Feed".

115. **Sign in with username, email, or legal name** (one box). Email if it has "@", else
     username, else legal name (case-insensitive). A legal name only works when exactly one member
     has it; otherwise the member is told to use their username or email. Sign-up now requires
     legal first and last name, a unique username (3–20 letters, numbers, dots, underscores),
     and email. Older accounts without a username still sign in with email or name.
116. **Cards and runner pay.** Members save a debit card, credit card, or bank account to pay
     (Stripe keeps the numbers). Runner earnings go **only to a debit card**: a payout account
     with just a bank doesn't count as set up, and every payout (weekly or instant) is sent to
     the debit card on the runner's Stripe account. Needs the Stripe Connect setting that lets
     Express accounts add debit cards.
117. **Imported colleges get a "General" subgroup** on first search (and from the import script),
     so they show up in sign-up. Before this, the 2,312 imported schools couldn't be picked.

118. **At most 5 items per order** (quantity 1–5), checked on the server and in the forms.
119. **No membership stores.** Trips and requests can't name Costco, Sam's Club, BJ's, or
     PriceSmart: a runner can't shop there without their own paid membership.
120. **No age- or legally-restricted items**: alcohol, tobacco/nicotine/vapes, cannabis/THC,
     kratom, firearms/ammo and other weapons, lottery/scratch-offs, fireworks, prescription and
     behind-the-counter medicine. Checked four ways: typed text (title, notes, link), Claude's
     product read (it now returns `restricted`), restaurant order summaries, and runner receipts
     (a "restricted" check that flags the receipt for review). Stores that mainly sell these
     (liquor stores, smoke and vape shops, dispensaries, gun shops, casinos) can't be used.
     Harmless look-alikes are allowed (root beer, ginger ale, rubbing alcohol, glue guns).

121. **Two-tier pricing, no markups** (your model). Buyers reimburse the exact receipt plus a fee:
     - Fast food / drive-thru: **$8.00 flat** per order, $5.00 to the driver and $3.00 to
       Piggyback. Order size no longer changes it (the "large order" option is gone).
     - Grocery / big-box: **$5.50 driver fee** + platform fee **$2.50 + 5% of (receipt + $5.50)**.
       Example: $40 receipt → $5.50 + $4.78 → $50.28 total.
     The card hold covers a receipt at the full price limit; at delivery the platform fee is
     recomputed on the real receipt and the rest of the hold is released. Costco stays blocked
     (decision 119, membership store) even though it was named as an example here.
122. **Drivers must be 18+.** Before posting a run or accepting a request, a member enters their
     date of birth once (Become a driver page, /drive). Under 18 can't drive but can still order.
     Only an admin can change a saved date. Stripe also checks age during payout setup.
     Needs `prisma/sql/2026-12-05-driver-birthdate.sql` run on Neon **before** deploying.

123. **Blush minimal look** (template C, calm palette 4, chosen by you): white background, soft
     gray rounded tiles, pink (#d65a76) only for buttons and highlights, pill buttons, with a
     matching dark mode. Home opens with "Hey <name>", your balance, a big card for the next run
     you can join, and two tiles (newest request, latest finished run or your groups) above the
     feed. Profile button renamed "Change community or group".

## Not done / needs you

* **Run `prisma/sql/2026-12-03-holds-gps-receipts-admin.sql`, then
  `prisma/sql/2026-12-04-card-per-trip.sql` on Neon** before deploying this version (after the
  2026-11-30 file). Then create the company admin (docs/OPERATIONS.md §7).
* **Stripe webhook:** add `payment_intent.amount_capturable_updated` and `payment_intent.canceled`.

* **Run `prisma/sql/2026-11-30-upload-table.sql` on Neon** before deploying this version
  (store orders need it). Then compare Neon with the schema (command in docs/OPERATIONS.md).
* **Stripe keys** (test first): until then payments, payouts and cards are simulated.
* **Resend key + `EMAIL_FROM`** so verification codes are emailed. Without it, production signup
  can't finish unless `DEMO_MODE=true`.
* **Vercel settings:** `CRON_SECRET`, `PUBLIC_URL`, `SESSION_SECRET`, `QR_SECRET`; Neon history
  retention 30+ days.
* Typo-tolerant ("fuzzy") search with `pg_trgm`.
* **The Windows demo installer still bundles SQLite**, so it doesn't build since the move to
  Postgres. Either bundle a portable Postgres or drop the installer.
* **Anthropic API key**: without it, screenshot analysis is the offline heuristic.
* Push notifications, App Store wrapper, legal (terms, payments compliance, campus approval).

## 124. Legal documents, consent, Piggybank, display mode
- Thirteen public policies at /legal (Terms, Privacy, Payments & Fees, Refunds, Driver Agreement, Prohibited Items, Community, Safety, Location, AI, Cookies, DMCA, Accessibility), as content files in src/lib/legal/content. Company facts live in one place (src/lib/legal/company.ts); bump LEGAL_VERSION when the text changes materially.
- Everyone must be 18+ (not just drivers). Sign-up requires a checkbox; acceptance is recorded as a TERMS_ACCEPTED audit entry with the version (no schema change).
- Drivers must accept the current Driver Agreement (independent contractor, own taxes) before posting a run or accepting a request; recorded as DRIVER_AGREEMENT_ACCEPTED with the version, so a new version asks again, including existing drivers.
- Liability: capped at the greater of 6 months of fees or $100, with assumption of risk, member-dispute release (incl. Cal. Civ. Code § 1542 waiver), user indemnity, and a 1-year claim limit. Michigan law, AAA arbitration with a 30-day opt-out. Liability can't be removed entirely by law (fraud, gross negligence); the text says so to protect enforceability.
- GPS points older than 90 days are purged by the daily cron unless an order on the trip has an open dispute (matches the Privacy Policy).
- The balance/earnings screen is now "Piggybank": career earnings, this year, and any previous year (earnings minus dispute reversals, by UTC calendar year).
- Light / Dark / Auto display switch in Settings, saved on the device (localStorage) and applied before paint.
- Needs a lawyer's review before relying on it. The DMCA agent must be registered with the US Copyright Office.

## 125. Legal follow-ups after founder answers
- Official address is 2422 Shade Grove Drive, Flushing, MI 48433 (Genesee County); venue is Genesee County / E.D. Mich. No foreign registrations for now.
- Piggyback never holds user funds: Stripe Connect processes, holds, allocates and pays out. Stated in Terms, Payments, and the new Driver Earnings & Payouts Policy (the Runner Funds Policy, /legal/payouts).
- Piggyback provides, requires and verifies no driver insurance of any kind.
- Drivers get Form 1099-K from Stripe.
- Everyone gives a date of birth at sign-up; under 18 is refused (stored in User.birthDate, so drivers aren't asked again).
- Instant cash-out needs an explicit fee checkbox (1%, min $0.50, deducted, non-refundable; weekly is free).
- Terms add a jury-trial waiver and Genesee County venue; Privacy adds a request process (access, correct, delete, port, opt out; 45 days).

## 126. Store runs wait for Card Issuing; payment plan audit; college email domains
- Store runs (trips, requests, joins) stay closed until Stripe's `card_issuing` capability is active, then open on their own within 5 minutes. No deploy needed. `STORE_RUNS=open|closed` overrides. Fast food is never affected.
- Start trip issues the Trip Card before changing anything, so a Stripe error can't leave a trip half-started.
- Payment plan audit: Stripe payments carry tier, driver fee, platform fee and price limit in metadata. The admin dashboard shows revenue by tier. Stale driver-pay text was fixed, and Costco was removed from the store list.
- College email domains were checked against mail servers: 2,128 correct, 75 corrected from website hosts, 31 mapped to district domains, Bacone left blank. Neon update: prisma/sql/2026-12-04-college-email-domains.sql. Re-check any time with `npm run check-college-domains`.

## 127. "Open on your phone" only on a local computer
- The /phone QR handoff only works when Piggyback runs on a computer on the same Wi-Fi. It is hidden on the deployed site (VERCEL set) and for visitors already on a phone; /phone redirects to /login there. It also kept the demo password off the live site.

## 128. Public homepage at /, member feed at /home
- Signed-out visitors at / get the marketing homepage (template L of 13 drafts: big type, scrolling errands, how it works, both price tiers, runner earnings, safety, limits). Signed-in members are redirected to /home, the feed that used to live at /.
- Links, redirects, the tab bar, revalidation and the installed app's start page now point to /home. /legal's back link still goes to /.
- Log in opens the site's /login. Only the App Store / Google Play badges link to downloads (placeholder URLs in src/lib/app-links.ts; badge art is a lookalike to swap for the official art before launch).
- Corner light/dark toggle saves the same pb-theme setting as the in-app Display mode.
- Age stays 18+ for everyone, not just runners (in-person handoffs, payments and contracts, minors' privacy rules).

## 129. Store apps open to a plain login
- The App Store / Google Play builds (the native shell from decision 1) start at /home, so signed-out users see only the login screen, never the marketing homepage. The installed web app already does this (start_url /home).
- When the shell is built: if / is opened inside the app (the shell marks its requests, or display-mode is standalone), send it to /login instead of showing the homepage and its store badges. Not built yet; how the app is detected depends on the shell chosen (Capacitor or Expo).

## 130. Store apps are a Capacitor shell around the live site
- iOS and Android projects live in `android/` and `ios/`, built with Capacitor 9 from `capacitor.config.ts`. App ID `com.piggybackdelivery.app`, name "Piggyback".
- The app opens on `https://piggybackdeliveryapp.com/welcome` (logo and a Log in button; signed-in people go to /home) (override with `CAP_SERVER_URL` for test builds), so web deploys update the apps without resubmitting. A bundled offline page covers no-connection and blocked-network cases.
- The app adds `PiggybackApp` to its user agent; `/` redirects those requests to `/welcome`, which completes decision 129.
- Permissions: camera (QR handoff, receipts), photos (screenshots), location while running a trip.
- Not done yet: push notifications (needed for Apple's 4.2 review), signing keys, store listings. Steps in `native/README.md`.

## 131. Push notifications in the store apps
- Every `notify()` also pushes to the member's phones: Android through Firebase Cloud Messaging (HTTP v1), iPhone straight through Apple's push service (.p8 key). No third-party push service.
- Phones are stored in a new `PushDevice` table (`prisma/sql/2026-12-05-push-devices.sql`); a token belongs to whoever signed in last on that phone, and tokens the stores report as uninstalled are deleted.
- The app asks for permission after sign-in, never on the welcome screen. Tapping a notification opens its page.
- Off until `FIREBASE_SERVICE_ACCOUNT` / `APNS_*` are set. Setup steps in `native/README.md`.
- Known gap: signing out doesn't unregister the phone, so the last account keeps getting its pushes there until someone else signs in on it.

## 132. Clay Pop look for the member app
- Picked from the UI template gallery (template 3, "Clay Pop"). The member app now has puffy clay cards, pastel tiles, inputs that look pressed into the surface, a floating clay tab bar, and buttons that squish when tapped and spring back.
- All of it lives in `src/app/clay.css`, loaded after `globals.css`. It is styling only: no markup, routes or logic changed.
- Covers the member app (`.app` and the tab bar) and the public homepage (`.lp`, with class hooks added to `Landing.tsx`; no wording or layout changes). The admin console keeps its look. Light and dark both have a clay version.
- Motion turns off when the device asks for reduced motion.

## 133. Daily caps on paid AI checks
- Every order runs a paid screenshot check (Sonnet with web search) before the order is saved, so a failed or abandoned attempt never counted toward the active-order limit. A script could retry forever and run up the Anthropic bill.
- Now each check is logged as an `AI_CALL` audit row first, and capped: 25 per member per 24 hours (`AI_DAILY_PER_USER`) and 1,500 across everyone (`AI_DAILY_TOTAL`, a kill switch). Over the cap, orders are refused with a "try tomorrow" message; receipt reads fall back to typing the total.
- No schema change: it uses the existing AuditLog table. Provider spend limits (Anthropic, Vercel, Neon) are still the outer backstop and are set in their consoles.

## 134. Brutal Pop replaces Clay Pop, and a full local copy for testing
- The member app and homepage switch to a calmer version of template 8, "Brutal Pop": soft pastel blocks (butter, blush, sky, sage, peach) on a warm off-white, thin charcoal outlines with short offset shadows, bold sentence-case headings, and buttons that press flat when tapped. Dark mode uses muted versions with light grey outlines. Still styling only, in `src/app/brutal.css` (replacing `clay.css`); admin keeps its look.
- New Runs page (`/runs`), in the sidebar and the phone tab bar, listing open runs like Requests lists requests.
- Feed, Runs and Requests open on the member's group by default. A button next to the community name switches groups or shows everyone in the community (`?g=<groupId>` or `?g=all`). Members with no groups see the community.
- The sidebar profile link says "Account" when the account's first name is "Piggyback" (the company admin).
- `docker-compose.local.yml` runs the whole app on http://localhost:3401 with its own Postgres (port 54329) and the demo data from `prisma/seed.ts`. Next runs inside Linux because this Windows ARM64 PC can't load Prisma's engine. It never touches Neon, and with no Stripe or Anthropic keys it uses the simulators, so nothing costs money. Throwaway secrets live in the gitignored `.env.docker`.

## 135. Security hardening after the cookie/session review
- In production, `SESSION_SECRET` and `QR_SECRET` must be set to long random values (32+ characters, not the `dev-only…` placeholders). The app now refuses to sign sessions or QR codes otherwise, instead of quietly falling back to a known value that would let anyone forge a login cookie. Local and test runs keep the dev fallback (`src/lib/secrets.ts`).
- Every page now sends security headers: no framing (stops clickjacking), `nosniff`, a strict referrer policy, and a permissions policy that only allows camera, location and payments on our own site.
- `.env.sqlite.backup` (dev placeholders only) is no longer tracked and is gitignored.
