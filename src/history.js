import { csvCell } from './calculate.js';

export const historySeries = [
  { id: 'aluminum', label: 'Aluminum', unit: 'tonne', group: 'metal' },
  { id: 'copper', label: 'Copper', unit: 'tonne', group: 'metal' },
  { id: 'usd-cny', label: 'USD / CNY exchange rate', unit: 'CNY per USD', group: 'fx' },
  { id: 'freight-20GP', label: 'Ocean freight · 20GP', unit: 'container', group: 'freight' },
  { id: 'freight-40GP', label: 'Ocean freight · 40GP', unit: 'container', group: 'freight' },
  { id: 'freight-40HQ', label: 'Ocean freight · 40HQ', unit: 'container', group: 'freight' },
];

export function historyRows(history, series, range = '7', currency = 'CNY', today = new Date().toISOString().slice(0, 10)) {
  const records = history?.observations ?? [];
  const selected = new Map(records.filter(row => row.series === series && row.day <= today).map(row => [row.day, row]));
  const fxByDay = new Map(records.filter(row => row.series === 'usd-cny').map(row => [row.day, row]));
  let first = new Date(today + 'T00:00:00Z');
  if (range === 'all') {
    const earliest = [...selected.keys()].sort()[0];
    if (!earliest) return [];
    first = new Date(earliest + 'T00:00:00Z');
  } else first.setUTCDate(first.getUTCDate() - (Number(range) - 1));
  const rows = [];
  for (let cursor = new Date(first); cursor.toISOString().slice(0, 10) <= today; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const day = cursor.toISOString().slice(0, 10);
    const observation = selected.get(day);
    const fx = fxByDay.get(day);
    const needsFx = series !== 'usd-cny' && currency === 'CNY';
    rows.push({
      day, observation, fx,
      value: !observation ? null : needsFx ? (fx ? observation.value * fx.value : null) : observation.value,
      missingFx: Boolean(observation && needsFx && !fx),
    });
  }
  return rows;
}

export function historyCsv(history) {
  const rows = [
    ['Price observation history', 'Latest successfully retrieved observation per UTC day; not backfilled source history'],
    ['Recording started', history.startedAt],
    ['Observed day (UTC)', 'Series', 'Source value', 'Source currency', 'Unit', 'Source quote date', 'Retrieved at (UTC)', 'Source URL', 'Listing effective', 'Listing expires'],
    ...history.observations.map(row => [row.day, row.series, row.value, row.currency, row.unit, row.sourceDate, row.observedAt, row.source, row.effectiveAt, row.expiresAt]),
  ];
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
