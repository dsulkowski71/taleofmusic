/**
 * Operator details shown on the legal pages. Set them in the hosting panel before launch:
 * NEXT_PUBLIC_OPERATOR_NAME, NEXT_PUBLIC_OPERATOR_ADDRESS, NEXT_PUBLIC_CONTACT_EMAIL.
 */
export const legalConfig = {
  operatorName: process.env.NEXT_PUBLIC_OPERATOR_NAME?.trim() || "Daniel Sułkowski",
  operatorAddress: process.env.NEXT_PUBLIC_OPERATOR_ADDRESS?.trim() || null,
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "contact@taleofmusic.com",
  /** Date the current versions of the documents took effect. */
  effectiveDate: "2026-11-27",
};
