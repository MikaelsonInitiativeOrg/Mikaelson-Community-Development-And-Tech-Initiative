import { randomBytes } from "node:crypto";

/**
 * Paystack references for this site's sponsorships. The prefix tells the
 * shared webhook (/api/paystack/webhook) that a payment belongs to the
 * Initiative and not to another Mikaelson project on the same account.
 */
export const INITIATIVE_SPONSOR_REFERENCE = /^MCDTI-SP-[A-F0-9]{12}$/;

export function newSponsorReference() {
  return `MCDTI-SP-${randomBytes(6).toString("hex").toUpperCase()}`;
}
