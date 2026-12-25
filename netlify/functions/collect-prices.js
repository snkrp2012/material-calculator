import { collectPrices, netlifyHistory } from '../../server/netlify-history.js';

export const config = { schedule: '0 * * * *' };

export default async function collect() {
  const { collection } = await collectPrices(netlifyHistory());
  if (collection.warnings.length) console.warn(collection.warnings);
}
