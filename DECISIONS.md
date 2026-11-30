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

## Not done / needs you

* **Stripe Issuing approval** and a Stripe Connect onboarding screen for runners (payout
  account setup). The code paths exist; the onboarding UI does not.
* **Anthropic API key**: without it, analysis is the offline heuristic.
* **Production hosting** (see `docs/ARCHITECTURE.md` §8): Postgres, S3/R2 for screenshots,
  HTTPS (needed for the phone camera), cron to expire stale cards and holds.
* **Email verification codes, password reset, push notifications, App Store wrapper.**
* Legal: terms, payments compliance review, and campus approval.
