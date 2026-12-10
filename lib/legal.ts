// Who runs The Events Guy, for the privacy, data processing and charity payments pages.
// Anything still in [square brackets] needs your details before launch — it's highlighted on the pages.
export const OPERATOR = {
  // Confirmed 10 Dec 2026. Vercel's NEXT_PUBLIC_LEGAL_NAME / NEXT_PUBLIC_LEGAL_ADDRESS still override these if set.
  name: process.env.NEXT_PUBLIC_LEGAL_NAME || 'The Digital Facilitators Group Limited',
  address: process.env.NEXT_PUBLIC_LEGAL_ADDRESS || 'Suite A, 82 James Carter Road, Mildenhall, Bury St. Edmunds, Suffolk IP28 7DE',
  companyNo: process.env.NEXT_PUBLIC_COMPANY_NUMBER || '',
  ico: process.env.NEXT_PUBLIC_ICO_NUMBER || '[ICO registration number]',
  // privacy@ as agreed on 2 Dec; hello@ until privacy@ exists (set NEXT_PUBLIC_PRIVACY_EMAIL to switch).
  email: process.env.NEXT_PUBLIC_PRIVACY_EMAIL || 'hello@theeventsguy.co.uk',
  updated: '11 November 2026',
};

// How the charity share is worked out and paid. Confirm these with your accountant.
export const CHARITY_PAYMENTS = {
  basis: process.env.NEXT_PUBLIC_CHARITY_BASIS || '[before or after VAT and card fees — confirm]',
  frequency: process.env.NEXT_PUBLIC_CHARITY_FREQUENCY || 'every quarter',
};

/** Shows a placeholder highlighted so it's easy to spot before launch. */
export const isPlaceholder = (s: string) => s.startsWith('[');
