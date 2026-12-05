import { COMPANY as C, EFFECTIVE_DATE } from "../company";

export const privacy = {
  slug: "privacy",
  title: "Privacy Policy",
  summary: "What we collect, why, who we share it with, and your choices.",
  body: `
**Effective date: ${EFFECTIVE_DATE}**

This Privacy Policy explains how ${C.legalName} ("Piggyback," "we," "us") collects, uses, shares, and protects personal information when you use ${C.website}, our apps, and related services (the "Service"). It applies to all members, including Buyers and Drivers. Capitalized terms not defined here have the meaning given in our [Terms of Service](/legal/terms).

## 1. Information we collect

### Information you give us
- **Account information:** legal first and last name, username, email address, date of birth (to confirm you're 18 or older), password (stored only as a secure hash), your community and group memberships.
- **Driver information:** the information our payment processor collects to verify your identity and pay you.
- **Orders and requests:** stores, items, notes, product links, product screenshots, restaurant order confirmations, quantities, and handoff details.
- **Receipts:** photos of store receipts and the amounts Drivers enter.
- **Communications and content:** run notes, requests, ratings, reports, disputes, and messages you send us.

### Information collected automatically
- **Location:** if you're a Driver on an active trip, your device's precise GPS location while the trip is in progress, and your location when you check in at a store or upload a receipt. See our [Location Data Notice](/legal/location).
- **Device and usage data:** IP address, browser and device type, a device identifier, pages viewed, actions taken, timestamps, and error logs.
- **Cookies:** only the essential cookies needed to keep you signed in and secure. See our [Cookie Notice](/legal/cookies).

### Information from others
- **Our payment processor:** payment-method details such as card brand and last four digits, whether a card is debit or credit, payout status, identity-verification status, and transaction results. **We never receive or store full card numbers, CVV codes, bank account or routing numbers, or Social Security numbers;** The payment processor holds these.
- **Other members:** ratings, reports, and group invitations about you.

## 2. How we use information

- To provide the Service: create accounts, show runs and requests in your community, place and track orders, process payments, issue trip cards, and pay Drivers.
- To show a Buyer where their Driver is during an active trip, and to confirm a Driver arrived at the store.
- To read receipts and screenshots, estimate prices, split costs between orders, and check that purchases match orders (see our [AI Processing Disclosure](/legal/ai)).
- To keep the Service safe: verify identity and age, enforce our policies, prevent fraud and prohibited purchases, investigate reports and disputes, and secure accounts.
- To communicate with you: verification codes, receipts, order updates, policy changes, and support replies.
- To improve and analyze the Service, and to comply with legal obligations.

We don't sell your personal information, and we don't use it for targeted advertising.

## 3. How we share information

- **With other members, as needed for an order:** your first name, profile, ratings, and community are visible to members of your community. A Buyer and Driver on the same order see each other's first name and handoff details, and the Buyer sees the Driver's live location during the trip. Group content is visible to that group's members.
- **With service providers** who process data for us under contract: our payment processor (payments, cards, payouts, identity verification), Anthropic (AI reading of receipts and screenshots), Resend (email delivery), Vercel (hosting), Neon (database), and OpenStreetMap tile servers (map images; they receive your IP address).
- **For legal and safety reasons:** to comply with law or legal process, to protect the rights, property, or safety of Piggyback, our members, or the public, and to investigate fraud.
- **In a business transfer:** if Piggyback is involved in a merger, acquisition, financing, or sale of assets, information may be transferred as part of that deal.
- **With your consent** or at your direction.

## 4. How long we keep information

- **Driver GPS points** from trips: up to 90 days after the trip, unless needed for an open dispute or investigation.
- **Receipts, orders, payments, and payout records:** up to 7 years, to meet tax, accounting, and anti-fraud requirements.
- **Account information:** while your account is open, and for a reasonable period after closing it to resolve disputes, prevent fraud, and meet legal obligations.
- **Security and audit logs:** up to 2 years.

## 5. Your choices and rights

- **Access and update:** you can view and edit most account information in the app.
- **Delete:** you can ask us to delete your account and personal information by emailing ${C.email}. We'll delete or de-identify it, except what we must keep for legal, tax, fraud-prevention, or dispute reasons.
- **Location:** you can stop sharing location in your device settings, but you can't run an active trip without it.
- **Email:** you can't opt out of transactional emails (codes, receipts, order updates) while you have an account.

### How to make a privacy request
Email ${C.email} with the subject "Privacy request" and say whether you want to **access**, **correct**, **delete**, or **download (port)** your information, or **opt out**. We respond within 45 days (we may extend once by 45 days where the law allows, and we'll tell you why).

### Additional rights for some US residents
Depending on where you live (for example California, Colorado, Connecticut, Virginia, Utah, Texas, Oregon, and other states with privacy laws), you may have the right to: know what personal information we collect and how we use and share it; access a copy; correct it; delete it; opt out of the sale or sharing of personal information or targeted advertising (we don't sell or share it for those purposes); limit the use of sensitive personal information (we use precise location and account log-in only to provide the Service); and not be discriminated against for using these rights.

To make a request, email ${C.email} with the subject "Privacy request." We'll verify your identity by confirming your account email. You may use an authorized agent with your written permission. If we deny your request, you can appeal by replying to our decision; if we deny the appeal, you can contact your state attorney general.

**California "Shine the Light":** we don't share personal information with third parties for their own direct marketing.

## 6. Security

We use measures such as encrypted connections (HTTPS), hashed passwords, account lockout after repeated failed sign-ins, limited staff access, audit logs, and payment processing by a PCI-compliant provider. No method is perfectly secure, so we can't guarantee absolute security. If we learn of a breach affecting your personal information, we'll notify you as required by law.

## 7. Children

The Service is for people 18 and older. We don't knowingly collect personal information from anyone under 18, and we don't knowingly collect information from children under 13 as defined by the Children's Online Privacy Protection Act. If you believe someone under 18 has given us information, email ${C.email} and we'll delete it.

## 8. Where information is processed

We and our service providers process information in the United States. If you access the Service from outside the United States, your information will be transferred to and processed in the United States.

## 9. Changes

We'll post any changes here and update the effective date. If changes are material, we'll notify you in the app or by email before they take effect.

## 10. Contact

Email ${C.email}. This is the fastest way to reach us for any privacy question or request.
`,
};
