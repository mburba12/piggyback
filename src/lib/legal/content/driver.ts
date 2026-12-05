import { COMPANY as C, EFFECTIVE_DATE } from "../company";

export const driver = {
  slug: "driver",
  title: "Driver Agreement",
  summary: "Terms for members who run errands and get paid as Drivers.",
  body: `
**Effective date: ${EFFECTIVE_DATE}**

This Driver Agreement ("Agreement") is between you and ${C.legalName} ("Piggyback," "we," "us"). It applies whenever you post a run, accept a request, or otherwise act as a Driver on the Service. It is part of, and in addition to, the [Terms of Service](/legal/terms), including its arbitration agreement and class action waiver (Section 17). If this Agreement conflicts with the Terms on a driving matter, this Agreement controls.

## 1. Eligibility

- You must be **at least 18 years old**. You'll give your date of birth before your first run; it can't be changed later except by Piggyback staff.
- You must complete payout setup with our payment processor, including identity verification, and add a **debit card** to receive earnings. Bank accounts alone can't receive Driver pay.
- If you use a vehicle, you must hold a valid driver's license, keep the vehicle registered and legally insured, and follow all traffic laws. You may also walk, bike, or use transit.
- You must not be subject to any law, court order, or restriction that would prevent you from performing errands safely and legally.

## 2. Independent contractor relationship

- **You are an independent contractor, not an employee, agent, partner, or joint venturer of Piggyback.** Nothing in this Agreement creates an employment relationship.
- You decide whether, when, where, and how often to drive. You choose which runs to post and which requests to accept, and you may decline or stop at any time. There are no minimum hours, shifts, or quotas.
- You provide your own vehicle, phone, data plan, and other equipment, and pay your own expenses (gas, parking, tolls, maintenance, and insurance) unless the Service says otherwise.
- You aren't required to wear Piggyback branding, and you may use other apps or services at the same time.
- You're not entitled to employee benefits, workers' compensation, or unemployment insurance from Piggyback, to the extent allowed by law.
- Piggyback doesn't train you, set your hours, supervise how you shop or drive, or require you to accept any request. Ratings and policies exist to keep members safe and payments accurate, not to control how you do the work.
- **By accepting this Agreement, you acknowledge and agree that you are an independent contractor and not an employee of Piggyback, and that you won't hold yourself out as an employee or agent of Piggyback.**

## 3. Pay

- You earn the full Driver fee for each order you complete: **$5.50 per grocery or big-box store order** and **$5.00 per fast-food or drive-thru order**. The Driver fee is passed through to you; Piggyback keeps only its platform fee as described in the [Payments & Fees Terms](/legal/payments).
- An order is complete when the Buyer confirms the handoff with their QR or handoff code (or, in some cases, when we resolve the order in your favor).
- If a fast-food order turns out not to be prepaid, you must not pay for it. Leave it, report it in the app, and you still earn your fee.
- Earnings may be held for a short review period before they become available. You can be paid weekly at no charge, or cash out instantly to your debit card for a fee of 1% of the amount (minimum $0.50), which is shown before you confirm and deducted from the payout. See the [Driver Earnings & Payouts Policy](/legal/payouts). New accounts have lower limits until they build a track record.
- We may hold, reverse, or offset earnings for orders involving fraud, a policy violation, a chargeback, or an open dispute, while we investigate.

## 4. Trip cards and spending

- For store runs, Piggyback may issue you a virtual card ("Trip Card") funded for that trip. Its limit is set to cover the paid orders on your trip.
- **Use the Trip Card only to buy the items on the orders for that trip, at the store for that trip.** Never use it for your own purchases, for tips, for cash back, or at another store. Unauthorized use is a material breach and may be treated as theft.
- Don't exceed an order's price limit. If an item costs more, or isn't available, ask the Buyer in the app before buying a substitute.
- Never buy anything on the [Prohibited Items list](/legal/acceptable-use), even if a Buyer asks. Refuse and report the order.

## 5. Receipts and location

- Check in when you arrive at the store. This locks the orders on your trip and records your location.
- Upload a clear photo of every receipt promptly, and enter amounts accurately. Receipts may be read by AI and checked against your card spend, the store, the time, your location, and the orders.
- While a trip is active, the app shares your precise location with the Buyers on that trip and with Piggyback. See the [Location Data Notice](/legal/location).
- Submitting a false or altered receipt is a material breach and may be reported to law enforcement.

## 6. Handoffs and conduct

- Meet Buyers at the agreed place and time, in a public or well-lit area when possible, and confirm the handoff with the Buyer's code. Follow the [Safety Policy](/legal/safety) and [Community Guidelines](/legal/community).
- Handle items with care. Keep hot and cold items separate, keep perishable and prepared food at a safe temperature and deliver it promptly (generally within 2 hours of purchase), keep food in a clean container or bag, don't open sealed packaging, and don't deliver food that looks tampered with or spoiled. You are responsible for following any food-handling rules that apply where you drive.
- Don't harass, discriminate against, or threaten anyone, and don't ask Buyers to pay outside the app.

## 7. Taxes

**You are solely responsible for reporting your earnings and filing and paying all federal, state, and local taxes on them**, including income tax and self-employment tax, and for any business licenses your city or state requires. You agree to keep your own records; your Piggybank shows your earnings by year to help. Our payment processor issues you Form 1099-K as required by law, and you agree to provide accurate tax information when asked. Piggyback does not withhold taxes from your earnings.

## 8. Insurance and responsibility

- **You drive and run errands at your own risk.** You are responsible for your own safety, vehicle, and conduct while driving.
- **Piggyback does not provide, and is not responsible for, any insurance for Drivers** of any kind, including auto, health, disability, accident, liability, or property insurance. Piggyback doesn't require, check, or verify your insurance. Whether you are insured is your own decision and responsibility. Personal auto policies may exclude driving for pay; check with your insurer.
- To the extent allowed by law, you agree to indemnify and hold Piggyback harmless from claims, losses, and costs (including reasonable attorneys' fees) arising from your driving, your breach of this Agreement, or your violation of law or anyone's rights.

### Limitation of liability and release
The limitation of liability, assumption of risk, release, and time limit for claims in Section 16 of the [Terms of Service](/legal/terms) apply to your driving. To the fullest extent allowed by law, Piggyback isn't liable for any injury, accident, vehicle damage, traffic ticket, theft, or loss you suffer while driving or running errands.

## 9. Deactivation

We may limit or remove your ability to drive, or hold payouts, if you breach this Agreement or our policies, receive repeated serious complaints, misuse a Trip Card, submit false receipts, create safety risks, or if required by law. Where reasonable, we'll tell you why and give you a chance to respond by emailing ${C.email}. You may stop driving at any time.

## 10. Changes and contact

We may update this Agreement as described in the Terms; we'll give at least 14 days' notice of material changes, and you can stop driving if you don't agree. Questions: ${C.email}.
`,
};
