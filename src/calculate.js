export const round = (value, places = 2) => {
  const scale = 10 ** places;
  const magnitude = Math.abs(value);
  return Math.sign(value) * Math.round((magnitude + Number.EPSILON * Math.max(1, magnitude)) * scale) / scale;
};

export function allocateShipmentCost(amount, weights, rate = 1) {
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  if (!weights.length || totalWeight <= 0) return weights.map(() => 0);
  const cents = Math.round(round(amount * rate) * 100);
  const parts = weights.map((weight, index) => {
    const exact = cents * weight / totalWeight;
    return { index, cents: Math.floor(exact), fraction: exact - Math.floor(exact) };
  });
  let remaining = cents - parts.reduce((sum, part) => sum + part.cents, 0);
  const ranked = [...parts].sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (let i = 0; i < remaining; i++) ranked[i % ranked.length].cents++;
  return parts.map(part => part.cents / 100 / rate);
}

export function adjustedPrice(price, item, s) {
  if (price === null) return null;
  if (!s.adjust) return price;
  // Unknown weight is never silently interpreted as zero exposure.
  if (item.aluminum === null || item.copper === null) return null;
  const weightDivisor = item.unit === 'tonne' ? 1 : 1000;
  const Wa = item.aluminum / weightDivisor;
  const Wb = item.copper / weightDivisor;
  const { currentAl: AL1, baseAl: AL0, currentCu: C1, baseCu: C0, baseFx: R0, currentFx: R1 } = s;
  const P0 = price;
  // User-specified contract formula. The divisor is fixed, not a tax setting.
  return (P0 + (AL1 - AL0) * Wa / R0 / 1.13 + (C1 - C0) * Wb / R0 / 1.13) * R0 / R1;
}

export function calculate(items, s, roundingRate = 1) {
  // Round money in the quotation currency, avoiding double-rounding native CNY
  // prices through USD cents (e.g. CNY 97,750 must stay exactly CNY 97,750).
  const roundMoney = value => round(value * roundingRate) / roundingRate;
  const totalBase = items.reduce((sum, i) => sum + i.exw * i.quantity, 0);
  const weights = items.map(item => item.exw * item.quantity);
  const originAllocations = allocateShipmentCost(s.origin, weights, roundingRate);
  const freightAllocations = allocateShipmentCost(s.freight, weights, roundingRate);
  const rows = items.map((item, index) => {
    const exw = adjustedPrice(item.exw, item, s);
    let fob = adjustedPrice(item.fob, item, s);
    let cif = adjustedPrice(item.cif, item, s);
    if (s.mode === 'build') {
      const cannotAllocate = totalBase <= 0 && (s.origin > 0 || s.freight > 0);
      fob = exw === null || cannotAllocate ? null
        : roundMoney(roundMoney(exw * item.quantity) + originAllocations[index]) / item.quantity;
      cif = fob === null ? null
        : roundMoney((fob * item.quantity + freightAllocations[index]) / (1 - s.insurance / 100 * 1.1)) / item.quantity;
    }
    return { ...item, exwPrice: exw, fobPrice: fob, cifPrice: cif,
      exwTotal: exw === null ? null : roundMoney(exw * item.quantity),
      fobTotal: fob === null ? null : roundMoney(fob * item.quantity),
      cifTotal: cif === null ? null : roundMoney(cif * item.quantity),
    };
  });
  const sum = key => roundMoney(rows.reduce((n, r) => n + (r[key] ?? 0), 0));
  const complete = rows.every(r => r.cifTotal !== null);
  const cif = sum('cifTotal');
  const duty = roundMoney(cif * s.duty / 100);
  const specialTax = roundMoney((cif + duty) * s.specialTax / 100);
  const vat = roundMoney((cif + duty + specialTax) * s.vat / 100);
  return { rows, complete, cif, exw: sum('exwTotal'), fob: sum('fobTotal'),
    fobComplete: rows.every(r => r.fobTotal !== null),
    quantity: items.reduce((n, i) => n + i.quantity, 0),
    duty, specialTax, vat, landed: roundMoney(cif + duty + specialTax + vat + (items.length ? s.destination : 0)),
    deposit: roundMoney(cif * s.deposit / 100),
    metalAl: items.reduce((n, i) => n + (i.aluminum ?? 0) * i.quantity / (i.unit === 'tonne' ? 1 : 1000), 0),
    metalCu: items.reduce((n, i) => n + (i.copper ?? 0) * i.quantity / (i.unit === 'tonne' ? 1 : 1000), 0),
    missingWeights: items.some(i => i.aluminum === null || i.copper === null),
  };
}

// Guard both quoted CSV fields and spreadsheet formula injection.
export function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = "'" + text;
  return `"${text.replaceAll('"', '""')}"`;
}

export function quoteCsv(result, settings, currency = 'USD') {
  const rate = currency === 'CNY' ? settings.currentFx : currency === 'KHR' ? settings.khr : 1;
  const convert = (value, digits = 2) => value === null ? null : round(value * rate, digits);
  const unit = result.rows[0]?.unit === 'tonne' ? 'tonne' : 'm';
  const weightUnit = unit === 'tonne' ? 'kg/tonne' : 'kg/km';
  const records = [
    ['Quotation', settings.reference, settings.project],
    ['Route', 'China / Shanghai', 'Cambodia / Sihanoukville'],
    ['Quotation currency', currency, 'Conversion per USD', rate],
    ['Pricing mode', settings.mode, 'Metal adjustment', settings.adjust ? 'On' : 'Off'],
    ['Adjustment formula', 'P=(P0+(AL1-AL0)*Wa/R0/1.13+(C1-C0)*Wb/R0/1.13)*R0/R1'],
    ['Base Al CNY/kg', settings.baseAl, 'Current Al CNY/kg', settings.currentAl],
    ['Base Cu CNY/kg', settings.baseCu, 'Current Cu CNY/kg', settings.currentCu],
    ['Base CNY/USD', settings.baseFx, 'Current CNY/USD', settings.currentFx],
    ['Ocean freight USD / whole shipment', settings.mode === 'supplier' ? 'Included in supplier CIF' : settings.freight > 0 ? round(settings.freight) : 'NOT ENTERED'],
    ['Commodity', 'Specification', `Quantity (${unit})`, `MOQ (${unit})`, `Al ${weightUnit}`, `Cu ${weightUnit}`, `Material / EXW ${currency}/${unit}`, `FOB ${currency}/${unit}`, `CIF ${currency}/${unit}`, `CIF subtotal ${currency}`, 'Notes'],
    ...result.rows.map(r => [r.commodity, r.specification, r.quantity, r.moq, r.aluminum, r.copper, convert(r.exwPrice, 6), convert(r.fobPrice, 6), convert(r.cifPrice, 6), convert(r.cifTotal), r.note]),
    [`CIF total ${currency}`, result.complete ? convert(result.cif) : 'INCOMPLETE'],
    [`Import duty estimate ${currency}`, convert(result.duty)], [`Special tax estimate ${currency}`, convert(result.specialTax)],
    [`VAT estimate ${currency}`, convert(result.vat)], [`Destination costs ${currency}`, convert(settings.destination)],
    [`Landed estimate ${currency}`, result.complete ? convert(result.landed) : 'INCOMPLETE'],
    ['Disclaimer', 'Planning estimate only. Verify HS classification, origin eligibility, customs valuation, freight and taxes.'],
  ];
  return '\uFEFF' + records.map(row => row.map(csvCell).join(',')).join('\r\n');
}
