import { COMPANY as C, EFFECTIVE_DATE } from "../company";

export const acceptableUse = {
  slug: "acceptable-use",
  title: "Prohibited Items & Acceptable Use Policy",
  summary: "What can't be bought on Piggyback, and how the Service may not be used.",
  body: `
**Effective date: ${EFFECTIVE_DATE}**

This policy is part of the [Terms of Service](/legal/terms) of ${C.legalName} ("Piggyback"). It applies to Buyers and Drivers.

## 1. Prohibited items

You may not request, buy, accept, or deliver any of the following through Piggyback, even if you're old enough to buy them yourself:

- Alcohol of any kind, including beer, wine, spirits, hard seltzer, and hard cider
- Tobacco and nicotine products, including cigarettes, cigars, vapes, e-liquids, pouches, and rolling papers
- Cannabis, THC, CBD intoxicants, delta-8, kratom, and similar products
- Firearms, ammunition, firearm parts, knives sold as weapons, pepper spray, and other weapons
- Lottery tickets, scratch-offs, and other gambling products
- Fireworks and explosives
- Prescription drugs, and behind-the-counter or ID-restricted medicine (such as pseudoephedrine products)
- Gift cards, prepaid cards, money orders, and cash back
- Anything illegal, stolen, counterfeit, or recalled, or that the store won't sell to the Driver
- Live animals and hazardous materials

The app automatically blocks many of these, but it can't catch everything. You're responsible for following this list.

## 2. Prohibited stores

- **Membership-only stores** (such as Costco, Sam's Club, and BJ's Wholesale) can't be used, because the Driver would need to use their own membership.
- Liquor stores, smoke and vape shops, dispensaries, and gun stores can't be used.

## 3. Order limits

Each order may contain up to **5 items**. Don't split one large order into many orders to get around this limit.

## 4. Acceptable use

You may not:

- Give false information, impersonate someone, or use another person's account
- Pay or ask to be paid outside the app for an order arranged on Piggyback
- Misuse a Trip Card, submit false receipts, or file false disputes or chargebacks
- Harass, threaten, stalk, or discriminate against anyone (see the [Community Guidelines](/legal/community))
- Post illegal, sexually explicit, hateful, or infringing content, or spam
- Scrape, reverse engineer, overload, or probe the Service for security weaknesses, or access accounts or data that aren't yours
- Use the Service for commercial resale, or on behalf of a business, without our written permission
- Use the Service if you're under 18

## 5. Enforcement

We may cancel orders, remove content, limit features, hold payouts, or suspend or close accounts that break this policy. We may report illegal activity to law enforcement. Report a violation at ${C.email}.
`,
};
