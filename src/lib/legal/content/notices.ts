import { COMPANY as C, EFFECTIVE_DATE } from "../company";

const eff = `**Effective date: ${EFFECTIVE_DATE}**`;

export const copyright = {
  slug: "copyright",
  title: "Copyright Policy (DMCA)",
  summary: "How to report content that infringes your copyright.",
  body: `
${eff}

${C.legalName} ("Piggyback") respects intellectual property rights and responds to notices under the Digital Millennium Copyright Act (DMCA), 17 U.S.C. § 512.

## 1. Reporting infringement
Send a written notice to our designated agent with:
- your physical or electronic signature;
- identification of the copyrighted work you claim is infringed;
- identification of the material on Piggyback and where it is (a link or description);
- your name, address, phone number, and email;
- a statement that you have a good-faith belief the use isn't authorized by the owner, its agent, or the law; and
- a statement, under penalty of perjury, that the notice is accurate and you're the owner or authorized to act for the owner.

**Designated agent:** Copyright Agent, ${C.legalName}, ${C.address}, ${C.email}

## 2. Counter-notice
If your content was removed and you believe it was a mistake or misidentification, send a counter-notice with your signature, identification of the removed material and its former location, a statement under penalty of perjury that you believe it was removed by mistake, your name, address, and phone number, and your consent to the jurisdiction of the federal court for your district (or, if outside the US, any district where Piggyback may be found). We may restore the content in 10 to 14 business days unless the complainant tells us they've filed a lawsuit.

## 3. Repeat infringers
We will close the accounts of members who repeatedly infringe others' copyrights.
`,
};

export const location = {
  slug: "location",
  title: "Location Data Notice",
  summary: "When Piggyback uses your location, who sees it, and how long it's kept.",
  body: `
${eff}

This notice explains how ${C.legalName} ("Piggyback") uses precise location data. It supplements our [Privacy Policy](/legal/privacy).

## 1. When we collect location
- **Drivers on an active trip:** your device's GPS location is collected while a trip is in progress, from when you start the trip until it's finished or cancelled.
- **Store check-in and receipts:** your location is recorded when you check in at the store and when you upload a receipt, to confirm the purchase was made there.
- We don't collect location from Buyers, and we don't track Drivers when no trip is active.

## 2. Who sees it
- Buyers with an order on your trip can see your live location on a map until their order is handed off.
- Piggyback staff can see it to support orders, resolve disputes, and investigate safety or fraud reports.
- Map images are loaded from OpenStreetMap tile servers, which receive your IP address but not your account information.

## 3. How long we keep it
Trip GPS points are kept for up to 90 days after the trip, longer only if needed for an open dispute, investigation, or legal requirement. Store check-in and receipt locations are kept with the order record.

## 4. Your choices
Location permission is controlled in your browser or device settings. You can't run an active trip without it, but you can turn it off at any time and stop driving. Questions: ${C.email}.
`,
};

export const ai = {
  slug: "ai",
  title: "AI Processing Disclosure",
  summary: "Which features use artificial intelligence and what that means for you.",
  body: `
${eff}

${C.legalName} ("Piggyback") uses artificial intelligence (AI) services to help run some features. This disclosure supplements our [Privacy Policy](/legal/privacy) and [Terms of Service](/legal/terms).

## 1. Features that use AI
- **Product screenshots and links:** AI reads a screenshot or product page to identify the item and estimate its price, so the app can set a price limit.
- **Restaurant order confirmations:** AI reads a screenshot to check the order is from the right restaurant and appears to be prepaid.
- **Receipts:** AI reads receipt photos to find totals and line items, match them to orders, split costs between orders, and flag items that may be prohibited.

## 2. Who processes it
Images and text you upload for these features are sent to Anthropic, PBC, which provides the AI model. Under Anthropic's commercial terms, this data is not used to train its models. We don't send your password or payment details.

## 3. Limits
AI can make mistakes. Estimates and receipt readings can be wrong, so review your order and receipt. Final charges are based on the actual receipt, and you can dispute an amount under the [Refund & Cancellation Policy](/legal/refunds). AI checks help enforce our policies, but staff review disputes and account actions.

## 4. Choices
If you'd rather not use AI reading, type item details and prices yourself instead of uploading a screenshot. Receipt reading is part of how store runs work and can't be turned off for Drivers. Questions: ${C.email}.
`,
};

export const cookies = {
  slug: "cookies",
  title: "Cookie Notice",
  summary: "The small number of cookies Piggyback uses.",
  body: `
${eff}

## 1. What we use
${C.legalName} ("Piggyback") uses only **essential cookies and similar storage**:
- a secure session cookie that keeps you signed in;
- security cookies that protect forms and sign-in from abuse; and
- local settings stored on your device, such as your theme.

Payment pages from our payment processor may set their own cookies to prevent fraud.

## 2. What we don't use
We don't use advertising cookies, cross-site tracking, or third-party analytics cookies, and we don't sell or share data for targeted advertising. If this changes, we'll update this notice and ask for consent where the law requires.

## 3. Your choices
You can block or delete cookies in your browser, but you won't be able to stay signed in without the session cookie. Questions: ${C.email}.
`,
};

export const accessibility = {
  slug: "accessibility",
  title: "Accessibility Statement",
  summary: "Our commitment to making Piggyback usable for everyone.",
  body: `
${eff}

${C.legalName} wants Piggyback to be usable by everyone. We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.1 Level AA, including keyboard navigation, readable contrast in light and dark modes, text alternatives, and screen-reader support.

Some parts may not yet fully meet this goal, such as maps and uploaded images. If you have trouble using any part of Piggyback, email ${C.email} with the page and the problem, and we'll help you complete your task and work on a fix. We aim to reply within 3 business days.
`,
};
