import { COMPANY as C, EFFECTIVE_DATE } from "../company";

export const safety = {
  slug: "safety",
  title: "Safety Policy",
  summary: "Tips and rules for safe runs and handoffs.",
  body: `
**Effective date: ${EFFECTIVE_DATE}**

Piggyback members meet in person. Piggyback doesn't screen members with background checks and can't guarantee anyone's conduct, so please use good judgment. This policy is part of the [Terms of Service](/legal/terms).

## 1. In an emergency
**Call 911 first.** Then report the incident to us at ${C.email} so we can act on the account.

## 2. Handoffs
- Meet in a public, well-lit place, such as a building lobby, front desk, or common area, when possible.
- You never have to let anyone into your room or home, or get into anyone's car.
- Confirm the handoff with the code in the app. Don't hand over an order to someone who can't show the right code.
- If something feels wrong, leave and report it.

## 3. Driving
- Obey traffic laws. Never use the app while driving. Check orders and messages only when parked.
- Drivers are responsible for their own vehicle, license, and insurance (see the [Driver Agreement](/legal/driver)).
- Don't drive impaired, tired, or in unsafe weather to finish a run. Cancelling is always OK.

## 4. Food safety
- Keep hot and cold items separate when practical and deliver perishable items promptly.
- Don't open sealed packaging or tamper with food.
- Buyers with allergies should check labels themselves; Drivers can't guarantee ingredients.

## 5. Privacy and location
Live location is shared only during an active trip and only with the Buyers on that trip (see the [Location Data Notice](/legal/location)). Don't share another member's location, address, or schedule.

## 6. Prohibited items
Never buy or carry items on the [Prohibited Items list](/legal/acceptable-use), even if asked.

## 7. Reporting
Report unsafe behavior, harassment, or a policy violation from the app or at ${C.email}. We review reports and may suspend accounts while we investigate. We cooperate with law enforcement where appropriate.
`,
};
