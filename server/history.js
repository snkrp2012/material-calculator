import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

const seriesIds = new Set(['aluminum', 'copper', 'usd-cny', 'freight-20GP', 'freight-40GP', 'freight-40HQ']);
const isoDay = value => {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 10) : null;
};

/** Server-side price observations only; never stores user quotations or API keys. */
export function createHistoryStore(file, clock = () => new Date()) {
  let document;
  let queue = Promise.resolve();
  const now = () => clock().toISOString();
  async function load() {
    if (document) return document;
    try {
      const parsed = JSON.parse(await readFile(file, 'utf8'));
      if (parsed.version !== 1 || !isoDay(parsed.startedAt) || !Array.isArray(parsed.observations)
        || parsed.observations.some(row => !seriesIds.has(row.series) || !Number.isFinite(row.value) || row.value <= 0
          || !/^\d{4}-\d{2}-\d{2}$/.test(row.day) || isoDay(row.observedAt) !== row.day
          || !['USD', 'CNY'].includes(row.currency) || typeof row.source !== 'string')) {
        throw new Error('Invalid history document');
      }
      document = parsed;
    } catch (error) {
      if (error.code !== 'ENOENT') throw new Error('Saved price history could not be read. Existing data has not been overwritten.');
      document = { version: 1, startedAt: now(), updatedAt: null, observations: [] };
    }
    return document;
  }
  function serial(action) {
    const pending = queue.then(action);
    queue = pending.catch(() => {});
    return pending;
  }
  function eligible(source, day) {
    // A fallback or yesterday's cached response is not a new live observation.
    return source?.status === 'fetched' && typeof source.source === 'string' && isoDay(source.fetchedAt) === day;
  }
  function save(build) {
    return serial(async () => {
      const current = await load();
      const day = now().slice(0, 10);
      const incoming = build(day).filter(row => Number.isFinite(row.value) && row.value > 0);
      const records = new Map(current.observations.map(row => [`${row.day}:${row.series}`, row]));
      let changed = false;
      for (const row of incoming) {
        const id = `${row.day}:${row.series}`;
        const previous = records.get(id);
        if (previous && previous.observedAt > row.observedAt) continue;
        if (previous && JSON.stringify(previous) === JSON.stringify(row)) continue;
        records.set(id, row);
        changed = true;
      }
      if (!changed) return structuredClone(current);
      const next = {
        ...current, updatedAt: now(),
        observations: [...records.values()].sort((a, b) => a.day.localeCompare(b.day) || a.series.localeCompare(b.series)),
      };
      await mkdir(path.dirname(file), { recursive: true });
      // One write queue, atomic replacement. A failed write never replaces old data.
      await writeFile(file + '.tmp', JSON.stringify(next, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
      await rename(file + '.tmp', file);
      document = next;
      return structuredClone(next);
    });
  }
  return {
    read: () => serial(async () => structuredClone(await load())),
    saveMarket: market => save(day => {
      const rows = [];
      for (const series of ['aluminum', 'copper']) {
        const quote = market?.[series];
        if (eligible(quote, day)) rows.push({
          day, series, value: quote.value, currency: 'USD', unit: 'tonne',
          sourceDate: isoDay(quote.date), observedAt: quote.fetchedAt, source: quote.source,
        });
      }
      if (eligible(market?.fx, day)) rows.push({
        day, series: 'usd-cny', value: market.fx.cny, currency: 'CNY', unit: 'per USD',
        sourceDate: isoDay(market.fx.date), observedAt: market.fx.fetchedAt, source: market.fx.source,
      });
      return rows;
    }),
    saveFreight: listing => save(day => {
      if (!eligible(listing, day)) return [];
      return (listing.rates ?? []).filter(rate => ['20GP', '40GP', '40HQ'].includes(rate.id)).map(rate => ({
        day, series: `freight-${rate.id}`, value: rate.usd, currency: 'USD', unit: 'container',
        sourceDate: null, observedAt: listing.fetchedAt, source: listing.source,
        effectiveAt: listing.effectiveAt, expiresAt: listing.expiresAt,
        carrier: listing.carrier, via: listing.via,
      }));
    }),
  };
}
