import { terms } from "./content/terms";
import { privacy } from "./content/privacy";
import { driver } from "./content/driver";
import { payments } from "./content/payments";
import { refunds } from "./content/refunds";
import { acceptableUse } from "./content/acceptable-use";
import { community } from "./content/community";
import { safety } from "./content/safety";
import { payouts } from "./content/payouts";
import { copyright, location, ai, cookies, accessibility } from "./content/notices";

export type LegalDoc = { slug: string; title: string; summary: string; body: string };

/** Every public legal document, in the order the /legal index lists them. */
export const LEGAL_DOCS: LegalDoc[] = [
  terms, privacy, payments, refunds, driver, payouts, acceptableUse, community, safety, location, ai, cookies, copyright, accessibility,
];

export function legalDoc(slug: string): LegalDoc | undefined {
  return LEGAL_DOCS.find((d) => d.slug === slug);
}
