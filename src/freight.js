// Public UFSOO listing observed 22 Dec 2026. Retained only as a labeled fallback.
export const freightReference = {
  publisher: 'UFSOO',
  source: 'https://en.ufsoo.com/fcl/shanghai-to-sihanoukville-oocl-1294173-7683.html',
  checkedAt: '2026-12-22',
  origin: 'Shanghai',
  destination: 'Sihanoukville',
  via: 'Singapore',
  carrier: 'OOCL',
  transitDays: 14,
  schedule: '3|6',
  effectiveAt: '2026-12-19',
  expiresAt: '2027-01-16',
  status: 'snapshot',
  currency: 'USD',
  rates: [
    { id: '20GP', label: '20-foot general purpose', type: '20GP', usd: 695, basis: 'per container' },
    { id: '40GP', label: '40-foot general purpose', type: '40GP', usd: 1300, basis: 'per container' },
    { id: '40HQ', label: '40-foot high cube', type: '40HQ', usd: 1300, basis: 'per container' },
  ],
  surcharges: [
    { code: 'THC', currency: 'CNY', byContainer: { '20GP': 718, '40GP': 1077, '40HQ': 1077 } },
    { code: 'SC', currency: 'CNY', byContainer: { '20GP': 30, '40GP': 30, '40HQ': 30 } },
    { code: 'DOC', currency: 'CNY', amount: 450 },
    { code: 'MDF', currency: 'CNY', amount: 53 },
    { code: 'TLX', currency: 'CNY', amount: 300 },
    { code: 'EIR', currency: 'CNY', byContainer: { '20GP': 20, '40GP': 20, '40HQ': 20 } },
    { code: 'BKF', currency: 'CNY', byContainer: { '20GP': 260, '40GP': 405, '40HQ': 405 } },
    { code: 'VGM', currency: 'CNY', byContainer: { '20GP': 17, '40GP': 17, '40HQ': 17 } },
    { code: 'AWF', currency: 'CNY', amount: 43 },
  ],
};

export function freightValidity(listing, today = new Date().toISOString().slice(0, 10)) {
  if (!listing.effectiveAt || !listing.expiresAt) return 'unknown';
  if (today < listing.effectiveAt) return 'not-yet-effective';
  if (today > listing.expiresAt) return 'expired';
  return 'within-listed-dates';
}
