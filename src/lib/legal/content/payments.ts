import { COMPANY as C, EFFECTIVE_DATE } from "../company";

export const payments = {
  slug: "payments",
  title: "Payments & Fees Terms",
  summary: "How pricing, card holds, charges, payouts, and chargebacks work.",
  body: `
**Effective date: ${EFFECTIVE_DATE}**

These Payments & Fees Terms are part of the [Terms of Service](/legal/terms) between you and ${C.legalName} ("Piggyback").

## 1. Our pricing: no markups

Piggyback never marks up the price of items. Buyers reimburse the **exact amount on the store receipt** (including the store's sales tax) and pay a per-order fee. There are two tiers:

### Fast food and drive-thru
- **$8.00 flat per order.** $5.00 goes to the Driver and $3.00 goes to Piggyback.
- The food itself is ordered and paid for directly in the restaurant's own app or website before you post the order. Piggyback never charges you for the food.

### Grocery and big-box stores
- **Driver fee:** $5.50 flat per order, paid in full to the Driver.
- **Platform fee:** $2.50 plus 5% of the order subtotal, where the subtotal is the receipt amount plus the $5.50 Driver fee. The platform fee funds payment protection (holding funds until the handoff), card processing, Trip Cards, and running the Service.
- **Example:** a $40.00 receipt → $5.50 Driver fee → platform fee of $2.50 + 5% × $45.50 = $4.78 → **total $50.28**.

Each order is limited to 5 items. Fees are shown before you pay. We may change fees as described in the Terms; changes never apply to orders already placed.

## 2. How you're charged

**Piggyback never holds or controls your money.** The payment processor processes every payment, holds authorized funds, allocates each payment between the Driver, the store purchase, and Piggyback's fee, and pays Drivers directly. Piggyback only instructs the payment processor through the app; funds never pass through a Piggyback bank account.


- **Payment processor.** Payments are processed by a third-party payment processor. By paying, you also agree to the payment processor's terms, which we'll show you when you add a payment method. You may pay with a debit card, credit card, or (where offered) a US bank account. The payment processor stores your payment details; Piggyback sees only the card brand, last four digits, and similar references.
- **Authorization hold (cards).** When you pay for a store order, we place a temporary authorization hold on your card for the order's price limit (based on the estimated price plus a buffer for price changes and sales tax) plus fees. This is not a charge. At the handoff, we charge only the actual receipt amount plus fees and release the rest of the hold. Your bank controls how quickly a released hold disappears from your statement, usually a few days.
- **Bank payments.** Bank (ACH) payments can't be held, so the full price-limit amount plus fees is charged up front, and any difference is refunded automatically at the handoff.
- **Fast food.** The $8.00 fee is charged when you pay for the order.
- **Price limit.** The Driver may not spend more than your price limit without your approval. If the receipt is lower than estimated, you pay less.
- **Requests.** When you post a request, you pay before Drivers can see it. If no Driver accepts it before it expires, the hold is released or your payment is refunded.

## 3. Receipts and cost splits

Drivers upload receipt photos. When one receipt covers several orders, we split it by each order's matched items; tax is divided in proportion to each order's share. AI and automated checks help read receipts and compare them with the Trip Card spend, but you can raise a dispute if an amount looks wrong (see the [Refund & Cancellation Policy](/legal/refunds)).

## 4. Trip Cards

For store runs, our card partner may issue the Driver a virtual card funded for the trip. Trip Card purchases are funded by Buyers' payments for that trip. Trip Cards may only be used for the orders on that trip; misuse is a violation of the [Driver Agreement](/legal/driver).

## 5. Driver payouts

- Drivers receive 100% of the Driver fee for each completed order.
- Payouts are made through our payment processor **to the Driver's debit card**. Drivers must complete the payment processor's onboarding and identity verification.
- Earnings may be pending for a short review period. Weekly payouts are free. **Instant cash-out costs 1% of the amount cashed out, with a minimum of $0.50** (for example, $0.50 on $20.00 and $1.00 on $100.00). The fee is deducted from the amount you cash out, shown before you confirm, and not refundable once the payout is sent. Instant cash-out is optional and subject to daily limits.
- Our payment processor issues Form 1099-K to Drivers as required by law. Piggyback doesn't withhold taxes.

## 6. Chargebacks and fraud

If you dispute a charge with your bank instead of contacting us first, we may provide order details, receipts, and handoff records to our payment processor and your bank to respond. If a chargeback is decided against a Driver's order because of the Driver's conduct, we may reverse that Driver's earnings. Filing a false chargeback, or receiving an order and then claiming you didn't, may result in suspension. Please contact ${C.email} first; we can usually fix problems faster.

## 7. Taxes

Store receipts include the store's sales tax, which you reimburse. Piggyback's fees may be subject to sales or other taxes in some places; if so, we'll show them before you pay.

## 8. Errors

If we charge you incorrectly, tell us within 60 days at ${C.email} and we'll correct it. We may correct pricing or calculation errors even after a charge, by refunding you or, for amounts you owe, charging your payment method with notice.

## 9. Contact

Email ${C.email}.
`,
};
