import { COMPANY as C, EFFECTIVE_DATE } from "../company";

export const refunds = {
  slug: "refunds",
  title: "Refund & Cancellation Policy",
  summary: "When you can cancel, and what happens when something goes wrong.",
  body: `
**Effective date: ${EFFECTIVE_DATE}**

This policy is part of the [Terms of Service](/legal/terms) of ${C.legalName} ("Piggyback").

## 1. Cancelling as a Buyer

- **Before the Driver checks in at the store:** you can cancel in the app at no cost. Your authorization hold is released, or your payment is refunded in full.
- **After the Driver checks in at the store:** your order is **locked** and can't be cancelled, because the Driver may already be shopping for you.
- **Requests:** you can cancel a request any time before a Driver accepts it, for a full refund. Requests that no one accepts before they expire are cancelled and refunded automatically.
- **Fast food:** you can cancel the Piggyback order before the Driver checks in, and the $8.00 fee is refunded. Your restaurant order and payment are between you and the restaurant; ask the restaurant about cancelling it.

## 2. When a Driver cancels

If a Driver cancels a run or drops your order before the handoff, you won't be charged anything for that order. Your hold is released or your payment refunded.

## 3. Items not found or substituted

- If an item isn't available, the Driver marks it not found. You aren't charged for it, and if your whole order can't be filled, you aren't charged at all.
- The Driver may propose a substitute. You'll only be charged for it if you approve it in the app, and never above the price limit you approved.

## 4. Fast food that isn't actually prepaid

Fast-food orders must be prepaid in the restaurant's app. If the restaurant says your order isn't paid, the Driver won't pay for it and will leave it. The order is cancelled, and **you're charged the $5.00 Driver fee only**, which goes to the Driver for their trip. Piggyback's $3.00 fee is refunded. Repeated unpaid orders may lead to suspension.

## 5. Problems after the handoff

If something is wrong with a delivered order (a missing item, the wrong item, a damaged item, or an incorrect receipt amount), open a dispute from the order page within **48 hours** of the handoff, with a description and photos if possible.

- We review the receipt, photos, handoff record, and messages from both sides.
- If you were charged for an item you didn't receive, or charged more than the receipt, we refund the difference.
- If an item was damaged through the Driver's fault, we may refund it and adjust the Driver's earnings.
- Quality problems with a product itself (for example, spoiled food from the store) are generally the store's responsibility; we'll help where we reasonably can.

We aim to respond within 3 business days. Refunds go back to your original payment method; your bank may take 5 to 10 business days to show them.

## 6. Non-refundable cases

- Orders you confirmed received at the handoff, except as described in Section 5.
- Fees for orders cancelled after the store check-in, unless the Driver failed to deliver.
- Restaurant food, which you pay the restaurant for directly.

## 7. Contact

Questions about a refund: ${C.email}. Please include your username and the order number.
`,
};
