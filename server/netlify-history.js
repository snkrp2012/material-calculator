import { getStore } from '@netlify/blobs';
import seed from './history-seed.json' with { type: 'json' };
import { createObservationStore } from './history.js';
import { getMarket } from './market.js';
import { getFreightListing } from './freight.js';

export function netlifyHistory(store = getStore({ name: 'price-history', consistency: 'strong' })) {
  let current;
  return createObservationStore({
    async read() {
      current = await store.getWithMetadata('prices', { type: 'json' });
      return current === null ? seed : current.data;
    },
    async write(data) {
      const condition = current === null ? { onlyIfNew: true } : { onlyIfMatch: current.etag };
      const result = await store.setJSON('prices', data, condition);
      return result.modified;
    },
  });
}

export async function collectPrices(history) {
  const lastAttemptAt = new Date().toISOString();
  const [market, freight] = await Promise.all([getMarket(), getFreightListing()]);
  const warnings = [];
  for (const [name, quote] of Object.entries({ ...market, freight })) {
    if (['aluminum', 'copper', 'fx', 'freight'].includes(name) && quote.status !== 'fetched') {
      warnings.push(`${name}: source unavailable. No snapshot was saved.`);
    }
  }
  const saved = await history.saveAll(market, freight);
  return { ...saved, collection: { lastAttemptAt, warnings, intervalMinutes: 60 } };
}
