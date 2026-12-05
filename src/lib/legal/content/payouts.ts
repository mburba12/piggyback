import { COMPANY as C, EFFECTIVE_DATE } from "../company";

/** Public version of the Runner Funds Policy required by the Operating Agreement (Section 8.6). */
export const payouts = {
  slug: "payouts",
  title: "Driver Earnings & Payouts Policy",
  summary: "How Driver earnings are calculated, held, paid out, and adjusted.",
  body: `
**Effective date: ${EFFECTIVE_DATE}**

This policy (also called the Runner Funds Policy) explains how Driver earnings work at ${C.legalName} ("Piggyback"). It is part of the [Driver Agreement](/legal/driver) and the [Payments & Fees Terms](/legal/payments).

## 1. Who holds the money
**Piggyback never holds, controls, or takes possession of Buyer or Driver funds.** All payments are processed by a third-party payment processor. The payment processor charges Buyers, holds authorized funds until the handoff, allocates each payment between the store purchase, the Driver fee, and Piggyback's platform fee, and pays Drivers directly to their debit card. Funds never pass through a Piggyback bank account. Piggyback only gives the payment processor instructions through the app.

Your **Piggybank** in the app is a record of your earnings and payouts. It is not a bank account, deposit, escrow, or trust account, and it doesn't earn interest.

## 2. How earnings are calculated
- **Store orders:** $5.50 per completed order.
- **Fast-food and drive-thru orders:** $5.00 per completed order, including orders that turn out not to be prepaid, which you leave at the restaurant.
- You receive 100% of the Driver fee. Piggyback's platform fee is never taken from your earnings.
- Store purchase amounts (the receipt) are not earnings. They pass through our payment processor to pay the store and are never added to your Piggybank.

## 3. When earnings are earned and available
- An earning is **earned** when the Buyer confirms the handoff with their code (or when Piggyback resolves the order in your favor).
- Earnings are **pending** for a review period (currently 24 hours) and then become **available**.
- An earning tied to an open dispute or chargeback stays on hold until it's resolved.

## 4. Payouts
- **Weekly payout (free):** your whole available balance is paid automatically every Friday to your debit card.
- **Instant cash-out (optional):** costs **1% of the amount cashed out, minimum $0.50**, deducted from the payout. The exact fee and the amount you'll receive are shown before you confirm. The fee isn't refundable once the payout is sent.
- **Limits:** new accounts have lower daily instant and weekly limits, which go up after a track record of completed orders. Larger payouts may wait for a short review.
- **Method:** payouts go only to an eligible **debit card** in your name, set up through the payment processor. Bank accounts alone can't receive Driver pay.
- The payment processor, your card issuer, or the card network may cause delays outside Piggyback's control.

## 5. Refunds, disputes, and chargebacks
- If an order is refunded because the Driver didn't deliver, bought the wrong items, or broke our policies, the Driver fee for that order may be reversed.
- If a Buyer files a chargeback, the related earning is put on hold. If the chargeback is lost because of the Driver's conduct, the earning is reversed. If it's won or wasn't the Driver's fault, the hold is released.
- Reversals and adjustments appear in your Piggybank history with a reason. Nothing in that history is ever deleted.

## 6. Negative balances
If a reversal is larger than your available balance, your Piggybank may show a negative balance. Future earnings are applied to it first. Piggyback may ask you to repay a negative balance that remains for more than 90 days, and may limit driving until it is cleared. Piggyback won't charge your card or bank for it without your permission.

## 7. Prohibited deductions
Piggyback never deducts from your earnings for platform fees, marketing, equipment, insurance, or any amount not described in this policy. The only deductions are instant cash-out fees you choose, and reversals under Section 5.

## 8. If you stop driving or close your account
Your available balance is paid out at the next weekly payout. Pending earnings are paid once they clear. If your payout account or debit card can't receive a payout, we'll contact you; unclaimed amounts are handled as unclaimed property under applicable state law.

## 9. If Piggyback suspends operations
Because the payment processor, not Piggyback, holds the funds, your earned and available balance remains payable through the payment processor. Piggyback will instruct the payment processor to pay all earned balances, after pending disputes are resolved, before winding down.

## 10. Records and reconciliation
Piggyback keeps a record of every earning, payout, fee, and adjustment, reconciles it against the payment processor's records, and reviews it monthly. Our payment processor issues Form 1099-K as required by law. You're responsible for your own taxes (see the [Driver Agreement](/legal/driver)).

## 11. Questions
Email ${C.email}.
`,
};
