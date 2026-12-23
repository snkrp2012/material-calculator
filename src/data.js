export const sources = {
  aluminum: 'https://www.metal.com/aluminum?country_ids=1&currency_type=1',
  copper: 'https://www.metal.com/copper',
  fx: 'https://www.metal.com/rmb-base-exchange-rate',
  khr: 'https://www.exchangerate-api.com/docs/free',
  tariffs: 'https://www.trade.gov/country-commercial-guides/cambodia-import-tariffs',
  customs: 'https://customs.gov.kh/en',
  incoterms: 'https://iccwbo.org/business-solutions/incoterms-rules/incoterms-2020/',
};

// One-tonne examples based on the dated public benchmark snapshots below.
// These are material-price references, not confirmed EXW/FOB/CIF supplier quotes.
export const initialItems = [
  { id: 'sample-aluminum', commodity: 'Aluminum', specification: 'SMM A00 ingot · sample / tonne', unit: 'tonne', quantity: 1, moq: 1, aluminum: 1000, copper: 0, exw: 2947.24, fob: null, cif: null, note: 'Sample based on the 22 Dec 2026 SMM headline. No supplier premium, freight, insurance or customs costs included. Weight modeled as 1,000 kg of aluminum per tonne.' },
  { id: 'sample-copper', commodity: 'Copper', specification: 'SMM 1# cathode · CNY reference / tonne', unit: 'tonne', quantity: 1, moq: 1, aluminum: 0, copper: 1000, exw: 97750 / 6.6944, fob: null, cif: null, note: 'User-reported SMM yuan quote: CNY 97,750/tonne, reported 22 Dec 2026. Not an automatically fetched native-CNY price. No supplier premium, freight, insurance or customs costs included.' },
];

export const initialSettings = {
  project: 'Aluminum & copper · sample quotation',
  reference: 'QT-CN-KH-001',
  mode: 'build',
  adjust: true,
  baseAl: 2947.24 * 6.6944 / 1000, currentAl: 2947.24 * 6.6944 / 1000,
  baseCu: 97.75, currentCu: 97.75,
  baseFx: 6.6944, currentFx: 6.6944, khr: 4080.693849,
  origin: 0, freight: 0, insurance: 0,
  duty: 0, vat: 10, specialTax: 0, destination: 0,
  deposit: 10, validity: 30,
};

export const snapshot = {
  aluminum: { value: 2947.24, change: -16.03, percent: -0.54, date: '2026-12-22', status: 'snapshot', source: sources.aluminum, name: 'SMM A00 aluminum ingot', unit: 'USD/tonne' },
  copper: { value: 14601.76, change: 27.35, percent: 0.19, date: '2026-12-22', status: 'snapshot', source: sources.copper, name: 'SMM 1# copper cathode', unit: 'USD/tonne', cnyReference: { value: 97750, reportedAt: '2026-12-22', origin: 'user-reported' } },
  fx: { cny: 6.6944, khr: 4080.693849, date: '2026-12-22', status: 'snapshot', source: sources.fx, khrDate: '2026-12-22', khrStatus: 'snapshot', khrSource: sources.khr },
};
